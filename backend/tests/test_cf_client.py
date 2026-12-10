import asyncio
import httpx
import pytest

from app.services.cf_client import CodeforcesAPIError, CodeforcesClient


def test_rate_limiter_enforces_minimum_interval() -> None:
    current_time = 100.0
    sleeps: list[float] = []

    def fake_clock() -> float:
        return current_time

    async def fake_sleep(seconds: float) -> None:
        nonlocal current_time
        sleeps.append(seconds)
        current_time += seconds

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "OK", "result": []})

    client = CodeforcesClient(
        min_interval_seconds=2.05,
        max_retries=1,
        transport=httpx.MockTransport(handler),
        clock=fake_clock,
        sleep_fn=fake_sleep,
    )

    async def run_two() -> None:
        await client.fetch_contests()
        current_time_advance()
        await client.fetch_contests()

    def current_time_advance() -> None:
        nonlocal current_time
        current_time += 0.5

    asyncio.run(run_two())

    assert len(sleeps) == 1
    assert sleeps[0] == pytest.approx(1.55, abs=1e-6)


def test_retries_on_429_and_call_limit_exceeded_then_succeeds() -> None:
    attempts = 0
    sleeps: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(429, text="Too Many Requests")
        if attempts == 2:
            return httpx.Response(
                200,
                json={"status": "FAILED", "comment": "Call limit exceeded"},
            )
        return httpx.Response(200, json={"status": "OK", "result": [{"id": 1, "name": "R1"}]})

    client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=3,
        backoff_base_seconds=1.5,
        transport=httpx.MockTransport(handler),
        sleep_fn=fake_sleep,
    )

    result = asyncio.run(client.fetch_contests())
    assert attempts == 3
    assert result == [{"id": 1, "name": "R1"}]
    assert sleeps == [1.5, 3.0]


def test_raises_explicit_error_without_mock_fallback() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, text="Forbidden")

    client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=2,
        backoff_base_seconds=0.0,
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(CodeforcesAPIError) as exc_info:
        asyncio.run(client.fetch_problemset())

    assert exc_info.value.status_code == 502
    assert "403" in exc_info.value.message


def test_raises_on_timeout_after_retries() -> None:
    attempts = 0

    async def fake_sleep(seconds: float) -> None:
        return None

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("timed out", request=request)

    client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=2,
        backoff_base_seconds=0.1,
        transport=httpx.MockTransport(handler),
        sleep_fn=fake_sleep,
    )

    with pytest.raises(CodeforcesAPIError) as exc_info:
        asyncio.run(client.fetch_problemset())

    assert attempts == 2
    assert exc_info.value.status_code == 504


def test_transient_network_error_recovers_and_persistent_dns_error_is_human_readable() -> None:
    attempts = 0
    sleeps: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    def transient_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise httpx.ConnectError("temporary reset", request=request)
        return httpx.Response(200, json={"status": "OK", "result": [{"handle": "Agastya_Agarwal"}]})

    recovering_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=3,
        backoff_base_seconds=1.5,
        transport=httpx.MockTransport(transient_handler),
        sleep_fn=fake_sleep,
    )
    profile = asyncio.run(recovering_client.fetch_user_info("Agastya_Agarwal"))
    assert profile["handle"] == "Agastya_Agarwal"
    assert attempts == 2
    assert sleeps == [1.5]

    dns_sleeps: list[float] = []

    async def fake_dns_sleep(seconds: float) -> None:
        dns_sleeps.append(seconds)

    def dns_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("[Errno 8] nodename nor servname provided, or not known", request=request)

    dns_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=3,
        backoff_base_seconds=1.0,
        transport=httpx.MockTransport(dns_handler),
        sleep_fn=fake_dns_sleep,
    )
    with pytest.raises(CodeforcesAPIError) as exc_info:
        asyncio.run(dns_client.fetch_user_info("Agastya_Agarwal"))

    assert exc_info.value.status_code == 503
    assert dns_sleeps == [1.0, 2.0]
    assert "Could not resolve or reach codeforces.com" in exc_info.value.message
    assert "Previously cached data remains intact" in exc_info.value.message
