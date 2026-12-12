from typing import Any, Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.services.auth_service import (
    resolve_owner_for_read,
    resolve_owner_for_write,
    resolve_session_context,
)
from app.services.gamification_service import (
    get_gamification_summary,
    get_skill_tree_data,
    update_practice_goals,
)
from app.services.learning_service import (
    LearningValidationError,
    add_problem_to_list,
    complete_revision,
    create_study_list,
    delete_bookmark,
    delete_problem_note,
    delete_revision,
    delete_study_list,
    get_problem_note,
    get_study_list,
    list_bookmarks,
    list_curated_plans,
    list_note_summaries,
    list_revisions,
    list_study_lists,
    migrate_bookmarks,
    remove_problem_from_list,
    reorder_study_list,
    update_study_list,
    upsert_bookmark,
    upsert_problem_note,
    upsert_revision,
)
from app.services.recommendation_service import get_recommendations

router = APIRouter(prefix="/api", tags=["learning"])


class NoteUpsertPayload(BaseModel):
    content_markdown: str = ""
    approach: str = ""
    mistakes: str = ""
    time_complexity: str = ""
    space_complexity: str = ""
    code_snippet: str = ""


class BookmarkUpsertPayload(BaseModel):
    category: str = Field(default="General", max_length=48)
    labels: list[str] = Field(default_factory=list)


class BookmarkMigratePayload(BaseModel):
    problem_ids: list[str] = Field(default_factory=list)


class StudyListCreatePayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    category: str = Field(default="Custom", max_length=48)


class StudyListUpdatePayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    category: str | None = Field(default=None, max_length=48)


class StudyListItemAddPayload(BaseModel):
    problem_id: str = Field(..., min_length=1, max_length=32)
    note: str = Field(default="", max_length=300)


class StudyListReorderPayload(BaseModel):
    problem_ids: list[str] = Field(default_factory=list)


class RevisionUpsertPayload(BaseModel):
    reason: Literal[
        "solved_with_hints",
        "solved_independently",
        "important",
        "difficult",
        "retry_needed",
    ] = "important"
    next_revision_date: str | None = None
    completed: bool = False
    notes: str = Field(default="", max_length=1000)


class RevisionCompletePayload(BaseModel):
    next_revision_date: str | None = None
    mark_completed: bool = True


def _raise_validation(err: LearningValidationError) -> None:
    raise HTTPException(status_code=err.status_code, detail=str(err)) from err


# ------------------------------------------------------------------------------
# Personal Notes (local private)
# ------------------------------------------------------------------------------


@router.get("/notes")
def api_list_notes(
    request: Request,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    return list_note_summaries(request.app.state.settings.db_path, owner_id=owner_id)


@router.get("/notes/{problem_id}")
def api_get_note(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    try:
        return get_problem_note(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.put("/notes/{problem_id}")
def api_put_note(
    problem_id: str,
    payload: NoteUpsertPayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return upsert_problem_note(
            request.app.state.settings.db_path,
            problem_id,
            payload.model_dump(),
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.delete("/notes/{problem_id}")
def api_delete_note(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        deleted = delete_problem_note(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
        return {"deleted": deleted, "problem_id": problem_id}
    except LearningValidationError as err:
        _raise_validation(err)


# ------------------------------------------------------------------------------
# Bookmarks (local private + migration)
# ------------------------------------------------------------------------------


@router.get("/bookmarks")
def api_list_bookmarks(
    request: Request,
    search: str | None = None,
    category: str | None = None,
    label: str | None = None,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    return list_bookmarks(
        request.app.state.settings.db_path,
        search=search,
        category=category,
        label=label,
        handle=handle,
        owner_id=owner_id,
    )


@router.post("/bookmarks/migrate")
def api_migrate_bookmarks(
    payload: BookmarkMigratePayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    return migrate_bookmarks(
        request.app.state.settings.db_path, payload.problem_ids, owner_id=owner_id
    )


@router.put("/bookmarks/{problem_id}")
def api_put_bookmark(
    problem_id: str,
    payload: BookmarkUpsertPayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return upsert_bookmark(
            request.app.state.settings.db_path,
            problem_id,
            category=payload.category,
            labels=payload.labels,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.delete("/bookmarks/{problem_id}")
def api_delete_bookmark(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        deleted = delete_bookmark(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
        return {"deleted": deleted, "problem_id": problem_id}
    except LearningValidationError as err:
        _raise_validation(err)


# ------------------------------------------------------------------------------
# Custom Problem Lists (local private)
# ------------------------------------------------------------------------------


@router.get("/lists")
def api_list_custom_lists(
    request: Request,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    return list_study_lists(
        request.app.state.settings.db_path, handle=handle, owner_id=owner_id
    )


@router.post("/lists")
def api_create_custom_list(
    payload: StudyListCreatePayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return create_study_list(
            request.app.state.settings.db_path,
            title=payload.title,
            description=payload.description,
            category=payload.category,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.get("/lists/{list_id}")
def api_get_custom_list(
    list_id: str,
    request: Request,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    item = get_study_list(
        request.app.state.settings.db_path, list_id, handle=handle, owner_id=owner_id
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Custom list not found.")
    return item


@router.patch("/lists/{list_id}")
def api_update_custom_list(
    list_id: str,
    payload: StudyListUpdatePayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        item = update_study_list(
            request.app.state.settings.db_path,
            list_id,
            title=payload.title,
            description=payload.description,
            category=payload.category,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)
    if item is None:
        raise HTTPException(status_code=404, detail="Custom list not found.")
    return item


@router.delete("/lists/{list_id}")
def api_delete_custom_list(
    list_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    deleted = delete_study_list(
        request.app.state.settings.db_path, list_id, owner_id=owner_id
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Custom list not found.")
    return {"deleted": True, "id": list_id}


@router.post("/lists/{list_id}/items")
def api_add_list_item(
    list_id: str,
    payload: StudyListItemAddPayload,
    request: Request,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return add_problem_to_list(
            request.app.state.settings.db_path,
            list_id,
            payload.problem_id,
            note=payload.note,
            handle=handle,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.delete("/lists/{list_id}/items/{problem_id}")
def api_remove_list_item(
    list_id: str,
    problem_id: str,
    request: Request,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return remove_problem_from_list(
            request.app.state.settings.db_path,
            list_id,
            problem_id,
            handle=handle,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.put("/lists/{list_id}/reorder")
def api_reorder_list(
    list_id: str,
    payload: StudyListReorderPayload,
    request: Request,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return reorder_study_list(
            request.app.state.settings.db_path,
            list_id,
            payload.problem_ids,
            handle=handle,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


# ------------------------------------------------------------------------------
# Curated Study Plans (verified SQLite problem enrichment)
# ------------------------------------------------------------------------------


@router.get("/study-plans")
def api_list_study_plans(
    request: Request, handle: str | None = None
) -> dict[str, Any]:
    return list_curated_plans(request.app.state.settings.db_path, handle=handle)


# ------------------------------------------------------------------------------
# Revision System (local private)
# ------------------------------------------------------------------------------


@router.get("/revisions")
def api_list_revisions(
    request: Request,
    reason: str | None = None,
    status: str | None = None,
    due_filter: str | None = None,
    date_filter: str | None = None,
    handle: str | None = None,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    return list_revisions(
        request.app.state.settings.db_path,
        reason=reason,
        status=status,
        due_filter=due_filter,
        date_filter=date_filter,
        handle=handle,
        owner_id=owner_id,
    )


@router.put("/revisions/{problem_id}")
def api_put_revision(
    problem_id: str,
    payload: RevisionUpsertPayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        return upsert_revision(
            request.app.state.settings.db_path,
            problem_id,
            payload.model_dump(),
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)


@router.post("/revisions/{problem_id}/complete")
def api_complete_revision(
    problem_id: str,
    payload: RevisionCompletePayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        item = complete_revision(
            request.app.state.settings.db_path,
            problem_id,
            next_revision_date=payload.next_revision_date,
            mark_completed=payload.mark_completed,
            owner_id=owner_id,
        )
    except LearningValidationError as err:
        _raise_validation(err)
    if item is None:
        raise HTTPException(status_code=404, detail="Revision item not found.")
    return item


@router.delete("/revisions/{problem_id}")
def api_delete_revision(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        deleted = delete_revision(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
        return {"deleted": deleted, "problem_id": problem_id}
    except LearningValidationError as err:
        _raise_validation(err)


# ------------------------------------------------------------------------------
# Smart Recommendations
# ------------------------------------------------------------------------------


@router.get("/recommendations")
def api_get_recommendations(
    request: Request,
    handle: str | None = None,
    target_rating: int | None = Query(default=None, ge=800, le=3500),
    limit: int = Query(default=12, ge=1, le=30),
    include_revision: bool = True,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    return get_recommendations(
        request.app.state.settings.db_path,
        handle=handle,
        target_rating=target_rating,
        limit=limit,
        include_revision=include_revision,
        owner_id=owner_id,
    )


# ------------------------------------------------------------------------------
# Gamification, Practice Goals & DSA Skill Tree (Phase 10A)
# ------------------------------------------------------------------------------


class PracticeGoalsPayload(BaseModel):
    daily_goal: int = Field(..., ge=1, le=20)
    weekly_goal: int = Field(..., ge=1, le=100)


@router.get("/gamification")
def api_get_gamification(
    request: Request,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    ctx = resolve_session_context(request, strict_cookie=False)
    verified_handle = ctx.handle if ctx.authenticated and ctx.owner_id == owner_id else None
    return get_gamification_summary(
        request.app.state.settings.db_path,
        owner_id=owner_id,
        verified_handle=verified_handle,
    )


@router.put("/gamification/goals")
def api_update_gamification_goals(
    payload: PracticeGoalsPayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    return update_practice_goals(
        request.app.state.settings.db_path,
        owner_id=owner_id,
        daily_goal=payload.daily_goal,
        weekly_goal=payload.weekly_goal,
    )


@router.get("/skill-tree")
def api_get_skill_tree(
    request: Request,
    handle: str | None = None,
) -> dict[str, Any]:
    return get_skill_tree_data(
        request.app.state.settings.db_path,
        handle=handle,
    )
