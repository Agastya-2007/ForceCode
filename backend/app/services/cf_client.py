import asyncio
import time
from typing import Any, Callable
import httpx


class CodeforcesAPIError(Exception):
    """Raised when the official Codeforces API returns an error or cannot be reached."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        cf_comment: str | None = None,
        is_rate_limited: bool = False,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.cf_comment = cf_comment
        self.is_rate_limited = is_rate_limited


class CodeforcesClient:
    """Async client for the official Codeforces read-only JSON API.

    Enforces a strict minimum interval between requests (default 2.05s per official
    Codeforces API guidance), timeouts, and bounded exponential-backoff retries.
    """

    def __init__(
        self,
        *,
        base_url: str = "https://codeforces.com/api",
        min_interval_seconds: float = 2.05,
        timeout_seconds: float = 30.0,
        max_retries: int = 3,
        backoff_base_seconds: float = 2.0,
        transport: httpx.AsyncBaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleep_fn: Callable[[float], Any] = asyncio.sleep,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.min_interval_seconds = max(0.0, min_interval_seconds)
        self.timeout = httpx.Timeout(
            connect=10.0,
            read=timeout_seconds,
            write=10.0,
            pool=10.0,
        )
        self.max_retries = max(1, max_retries)
        self.backoff_base_seconds = max(0.0, backoff_base_seconds)
        self.transport = transport
        self._clock = clock
        self._sleep = sleep_fn
        self._lock = asyncio.Lock()
        self._last_request_ts: float | None = None

    async def _wait_for_rate_slot(self) -> None:
        async with self._lock:
            now = self._clock()
            if self._last_request_ts is not None and self.min_interval_seconds > 0:
                elapsed = now - self._last_request_ts
                remaining = self.min_interval_seconds - elapsed
                if remaining > 0:
                    await self._sleep(remaining)
            self._last_request_ts = self._clock()

    @staticmethod
    def _format_request_error(method: str, exc: httpx.RequestError, attempts: int) -> str:
        raw = str(exc).lower()
        is_dns = (
            "nodename nor servname" in raw
            or "name or service not known" in raw
            or "temporary failure in name resolution" in raw
            or "getaddrinfo" in raw
            or "errno 8" in raw
        )
        if is_dns:
            return (
                f"Could not resolve or reach codeforces.com while calling Codeforces API ({method}). "
                "Verify internet connectivity, proxy/VPN configuration, or ensure the backend server is not running inside a network-restricted environment. "
                "Previously cached data remains intact."
            )
        return (
            f"Temporary network error contacting Codeforces API ({method}) after {attempts} attempt(s): {exc}. "
            "Previously cached data remains intact."
        )

    async def request(self, method: str, params: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}/{method.lstrip('/')}"
        headers = {
            "User-Agent": "ForceCode/0.4 (educational competitive programming workspace)",
            "Accept": "application/json",
        }

        last_error: CodeforcesAPIError | None = None

        async with httpx.AsyncClient(
            timeout=self.timeout,
            transport=self.transport,
            headers=headers,
        ) as client:
            for attempt in range(self.max_retries):
                await self._wait_for_rate_slot()
                try:
                    response = await client.get(url, params=params)
                except httpx.TimeoutException as exc:
                    last_error = CodeforcesAPIError(
                        f"Codeforces API request timed out for {method} after {attempt + 1} attempt(s). Previously cached data remains intact.",
                        status_code=504,
                    )
                    if attempt < self.max_retries - 1:
                        await self._sleep(self.backoff_base_seconds * (2**attempt))
                        continue
                    raise last_error from exc
                except httpx.RequestError as exc:
                    last_error = CodeforcesAPIError(
                        self._format_request_error(method, exc, attempt + 1),
                        status_code=503,
                    )
                    if attempt < self.max_retries - 1:
                        await self._sleep(self.backoff_base_seconds * (2**attempt))
                        continue
                    raise last_error from exc

                if response.status_code == 403:
                    raise CodeforcesAPIError(
                        "Codeforces rejected the request (HTTP 403 Forbidden).",
                        status_code=502,
                    )

                if response.status_code in (429, 502, 503, 504):
                    is_429 = response.status_code == 429
                    last_error = CodeforcesAPIError(
                        f"Codeforces API temporarily unavailable (HTTP {response.status_code}).",
                        status_code=429 if is_429 else 503,
                        is_rate_limited=is_429,
                    )
                    if attempt < self.max_retries - 1:
                        await self._sleep(self.backoff_base_seconds * (2**attempt))
                        continue
                    raise last_error

                # Codeforces returns HTTP 400 with JSON {"status": "FAILED", "comment": "..."} for invalid handles
                if response.status_code >= 400 and response.status_code != 400:
                    raise CodeforcesAPIError(
                        f"Codeforces API returned HTTP {response.status_code} for {method}.",
                        status_code=502,
                    )

                try:
                    payload = response.json()
                except ValueError as exc:
                    raise CodeforcesAPIError(
                        f"Codeforces API returned invalid JSON for {method}.",
                        status_code=502,
                    ) from exc

                if not isinstance(payload, dict):
                    raise CodeforcesAPIError(
                        f"Unexpected Codeforces API response shape for {method}.",
                        status_code=502,
                    )

                status = payload.get("status")
                if status == "OK":
                    return payload.get("result")

                comment = str(payload.get("comment") or "Unknown Codeforces API error")
                lower_comment = comment.lower()
                is_limit = "call limit" in lower_comment or "limit exceeded" in lower_comment
                is_not_found = "not found" in lower_comment

                mapped_status = 429 if is_limit else 404 if is_not_found else 502
                last_error = CodeforcesAPIError(
                    comment if is_not_found else f"Codeforces API failed for {method}: {comment}",
                    status_code=mapped_status,
                    cf_comment=comment,
                    is_rate_limited=is_limit,
                )
                if is_limit and attempt < self.max_retries - 1:
                    await self._sleep(self.backoff_base_seconds * (2**attempt))
                    continue
                raise last_error

        assert last_error is not None
        raise last_error

    async def fetch_problemset(self) -> dict[str, Any]:
        result = await self.request("problemset.problems")
        if not isinstance(result, dict):
            raise CodeforcesAPIError(
                "Codeforces problemset.problems returned unexpected result type.",
                status_code=502,
            )
        return result

    async def fetch_contests(self, *, gym: bool = False) -> list[dict[str, Any]]:
        result = await self.request("contest.list", params={"gym": "true" if gym else "false"})
        if not isinstance(result, list):
            raise CodeforcesAPIError(
                "Codeforces contest.list returned unexpected result type.",
                status_code=502,
            )
        return result

    async def fetch_user_info(self, handle: str) -> dict[str, Any]:
        cleaned = handle.strip()
        if not cleaned:
            raise CodeforcesAPIError("Handle cannot be empty.", status_code=400)
        result = await self.request("user.info", params={"handles": cleaned})
        if not isinstance(result, list) or len(result) == 0 or not isinstance(result[0], dict):
            raise CodeforcesAPIError(
                f"Codeforces user '{cleaned}' not found.",
                status_code=404,
            )
        return result[0]

    async def fetch_user_rating(self, handle: str) -> list[dict[str, Any]]:
        result = await self.request("user.rating", params={"handle": handle.strip()})
        if not isinstance(result, list):
            raise CodeforcesAPIError(
                "Codeforces user.rating returned unexpected result type.",
                status_code=502,
            )
        return result

    async def fetch_user_status(
        self,
        handle: str,
        *,
        from_index: int = 1,
        count: int = 1000,
    ) -> list[dict[str, Any]]:
        result = await self.request(
            "user.status",
            params={
                "handle": handle.strip(),
                "from": max(1, from_index),
                "count": max(1, min(count, 10000)),
            },
        )
        if not isinstance(result, list):
            raise CodeforcesAPIError(
                "Codeforces user.status returned unexpected result type.",
                status_code=502,
            )
        return result
