"""Modular remote sandbox code execution providers (Judge0 CE & Wandbox)."""

import base64
from dataclasses import dataclass
import re
import time
from typing import Any, Protocol
import httpx

MAX_STREAM_CHARS = 65536
JAVA_PUBLIC_MAIN_RE = re.compile(r"\bpublic\s+class\s+Main\b")

CANONICAL_LANGUAGES: tuple[str, ...] = ("cpp17", "cpp20", "python3", "java")


def normalize_language_key(language: str) -> str:
    cleaned = language.strip().lower()
    if cleaned == "java21":
        return "java"
    if cleaned == "pypy3":
        return "python3"
    return cleaned


def _b64_encode(text: str) -> str:
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def _b64_decode(raw: str | None) -> str:
    if not raw:
        return ""
    try:
        return base64.b64decode(raw).decode("utf-8", errors="replace")[:MAX_STREAM_CHARS]
    except Exception:
        return str(raw)[:MAX_STREAM_CHARS]


@dataclass(frozen=True)
class ProviderLanguageInfo:
    key: str
    display_name: str
    version_label: str
    available: bool


@dataclass
class ProviderExecutionResult:
    provider: str
    language: str
    language_version: str
    status: str  # 'ok' | 'compile_error' | 'runtime_error' | 'time_limit' | 'memory_limit'
    stdout: str
    stderr: str
    compile_output: str
    time_ms: int | None
    memory_kb: int | None
    provider_status: str
    truncated: bool = False


class ProviderInfrastructureError(Exception):
    """Raised on provider outage, timeout, rate limit, or malformed response."""

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        status_code: int = 503,
        is_rate_limited: bool = False,
        may_have_executed: bool = False,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.provider = provider
        self.status_code = status_code
        self.is_rate_limited = is_rate_limited
        self.may_have_executed = may_have_executed


class ExecutionProvider(Protocol):
    name: str
    enabled: bool

    async def get_languages(self) -> list[ProviderLanguageInfo]:
        ...

    async def execute_case(
        self,
        *,
        language: str,
        source_code: str,
        stdin: str,
        cpu_time_limit_s: float = 5.0,
        memory_limit_kb: int = 262144,
    ) -> ProviderExecutionResult:
        ...


class Judge0Provider:
    """Judge0 CE remote execution adapter backed by Linux `isolate` sandboxes."""

    name = "judge0"

    FALLBACK_MAP: dict[str, tuple[int, str, str | None]] = {
        "cpp17": (105, "C++17 (GCC 14.1.0)", "-std=c++17 -O2"),
        "cpp20": (105, "C++20 (GCC 14.1.0)", "-std=c++20 -O2"),
        "python3": (109, "Python (3.13.2)", None),
        "java": (91, "Java (JDK 17.0.6)", None),
    }

    def __init__(
        self,
        *,
        base_url: str = "https://ce.judge0.com",
        enabled: bool = True,
        api_key: str | None = None,
        api_host: str | None = None,
        timeout_seconds: float = 15.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.enabled = enabled
        self.api_key = api_key
        self.api_host = api_host
        self.timeout = httpx.Timeout(
            connect=8.0,
            read=timeout_seconds,
            write=10.0,
            pool=8.0,
        )
        self.transport = transport
        self._resolved_map: dict[str, tuple[int, str, str | None]] | None = None
        self._resolved_at: float = 0.0

    def _headers(self) -> dict[str, str]:
        headers = {
            "User-Agent": "ForceCode/0.7 (remote code execution client)",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        if self.api_key:
            headers["X-RapidAPI-Key"] = self.api_key
        if self.api_host:
            headers["X-RapidAPI-Host"] = self.api_host
        return headers

    @staticmethod
    def _pick_latest_language(
        items: list[dict[str, Any]],
        prefix: str,
        exclude: tuple[str, ...] = (),
    ) -> tuple[int, str] | None:
        candidates: list[tuple[tuple[int, ...], int, str]] = []
        for entry in items:
            name = str(entry.get("name") or "")
            lang_id = entry.get("id")
            if not isinstance(lang_id, int) or not name.startswith(prefix):
                continue
            if any(ex in name for ex in exclude):
                continue
            nums = tuple(int(n) for n in re.findall(r"\d+", name))
            candidates.append((nums, lang_id, name))
        if not candidates:
            return None
        candidates.sort(key=lambda x: x[0], reverse=True)
        _, best_id, best_name = candidates[0]
        return best_id, best_name

    async def _ensure_languages(self) -> dict[str, tuple[int, str, str | None]]:
        if self._resolved_map and (time.monotonic() - self._resolved_at) < 21600:
            return self._resolved_map

        resolved = dict(self.FALLBACK_MAP)
        if not self.enabled:
            return resolved

        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(connect=6.0, read=8.0, write=6.0, pool=6.0),
                transport=self.transport,
                headers=self._headers(),
            ) as client:
                resp = await client.get(f"{self.base_url}/languages")
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list):
                        cpp_gcc = self._pick_latest_language(data, "C++ (GCC")
                        py3 = self._pick_latest_language(data, "Python (3.")
                        java_jdk = self._pick_latest_language(data, "Java (JDK", exclude=("JavaFX",)) or self._pick_latest_language(data, "Java (OpenJDK")
                        if cpp_gcc:
                            resolved["cpp17"] = (cpp_gcc[0], f"C++17 ({cpp_gcc[1].replace('C++ (', '').rstrip(')')})", "-std=c++17 -O2")
                            resolved["cpp20"] = (cpp_gcc[0], f"C++20 ({cpp_gcc[1].replace('C++ (', '').rstrip(')')})", "-std=c++20 -O2")
                        if py3:
                            resolved["python3"] = (py3[0], py3[1], None)
                        if java_jdk:
                            resolved["java"] = (java_jdk[0], java_jdk[1], None)
        except Exception:
            # Keep verified fallback mapping cleanly if /languages metadata check fails
            pass

        self._resolved_map = resolved
        self._resolved_at = time.monotonic()
        return resolved

    async def get_languages(self) -> list[ProviderLanguageInfo]:
        mapping = await self._ensure_languages()
        return [
            ProviderLanguageInfo(
                key=key,
                display_name=key.upper(),
                version_label=mapping[key][1],
                available=self.enabled,
            )
            for key in CANONICAL_LANGUAGES
        ]

    async def execute_case(
        self,
        *,
        language: str,
        source_code: str,
        stdin: str,
        cpu_time_limit_s: float = 5.0,
        memory_limit_kb: int = 262144,
    ) -> ProviderExecutionResult:
        if not self.enabled:
            raise ProviderInfrastructureError(
                "Judge0 CE provider is disabled in backend configuration.",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        key = normalize_language_key(language)
        mapping = await self._ensure_languages()
        if key not in mapping:
            raise ProviderInfrastructureError(
                f"Language '{language}' is not supported by Judge0 CE.",
                provider=self.name,
                status_code=400,
                may_have_executed=False,
            )

        lang_id, version_label, compiler_options = mapping[key]
        payload: dict[str, Any] = {
            "language_id": lang_id,
            "source_code": _b64_encode(source_code),
            "stdin": _b64_encode(stdin),
            "cpu_time_limit": min(5.0, max(1.0, cpu_time_limit_s)),
            "wall_time_limit": 10.0,
            "memory_limit": min(512000, max(32768, memory_limit_kb)),
            "enable_network": False,
        }
        if compiler_options:
            payload["compiler_options"] = compiler_options

        url = f"{self.base_url}/submissions"
        params = {"base64_encoded": "true", "wait": "true"}

        try:
            async with httpx.AsyncClient(
                timeout=self.timeout,
                transport=self.transport,
                headers=self._headers(),
            ) as client:
                response = await client.post(url, params=params, json=payload)
        except httpx.ConnectTimeout as exc:
            raise ProviderInfrastructureError(
                "Connection timed out before reaching Judge0 CE.",
                provider=self.name,
                status_code=504,
                may_have_executed=False,
            ) from exc
        except httpx.ReadTimeout as exc:
            raise ProviderInfrastructureError(
                "Judge0 CE took too long to respond after receiving the submission.",
                provider=self.name,
                status_code=504,
                may_have_executed=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ProviderInfrastructureError(
                f"Network error reaching Judge0 CE: {exc}",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            ) from exc

        if response.status_code == 429:
            raise ProviderInfrastructureError(
                "Judge0 CE rate limit reached (HTTP 429).",
                provider=self.name,
                status_code=429,
                is_rate_limited=True,
                may_have_executed=False,
            )

        if response.status_code >= 500 or response.status_code in (401, 403):
            raise ProviderInfrastructureError(
                f"Judge0 CE unavailable (HTTP {response.status_code}).",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        if response.status_code >= 400:
            raise ProviderInfrastructureError(
                f"Judge0 CE rejected request (HTTP {response.status_code}).",
                provider=self.name,
                status_code=400,
                may_have_executed=False,
            )

        try:
            data = response.json()
        except ValueError as exc:
            raise ProviderInfrastructureError(
                "Judge0 CE returned malformed JSON.",
                provider=self.name,
                status_code=502,
                may_have_executed=True,
            ) from exc

        if not isinstance(data, dict) or not isinstance(data.get("status"), dict):
            raise ProviderInfrastructureError(
                "Judge0 CE response missing execution status.",
                provider=self.name,
                status_code=502,
                may_have_executed=True,
            )

        status_obj = data["status"]
        status_id = int(status_obj.get("id") or 0)
        status_desc = str(status_obj.get("description") or "Unknown")

        if status_id in (13, 14):
            raise ProviderInfrastructureError(
                f"Judge0 CE sandbox error: {status_desc}",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        stdout = _b64_decode(data.get("stdout"))
        stderr = _b64_decode(data.get("stderr"))
        compile_out = _b64_decode(data.get("compile_output"))
        message = _b64_decode(data.get("message"))
        if message and not stderr:
            stderr = message

        raw_time = data.get("time")
        time_ms: int | None = None
        if raw_time is not None:
            try:
                time_ms = max(0, round(float(raw_time) * 1000))
            except (TypeError, ValueError):
                time_ms = None

        raw_mem = data.get("memory")
        memory_kb: int | None = None
        if raw_mem is not None:
            try:
                memory_kb = max(0, int(raw_mem))
            except (TypeError, ValueError):
                memory_kb = None

        if status_id == 6:
            mapped_status = "compile_error"
        elif status_id == 5:
            mapped_status = "time_limit"
        elif status_id in (3, 4):
            mapped_status = "ok"
        elif memory_kb is not None and memory_kb >= memory_limit_kb and "sigkill" in status_desc.lower():
            mapped_status = "memory_limit"
        else:
            mapped_status = "runtime_error"

        return ProviderExecutionResult(
            provider=self.name,
            language=key,
            language_version=version_label,
            status=mapped_status,
            stdout=stdout,
            stderr=stderr,
            compile_output=compile_out,
            time_ms=time_ms,
            memory_kb=memory_kb,
            provider_status=status_desc,
            truncated=len(stdout) >= MAX_STREAM_CHARS or len(stderr) >= MAX_STREAM_CHARS,
        )


class WandboxProvider:
    """Wandbox fallback adapter using strictly pinned compiler releases."""

    name = "wandbox"

    PINNED_COMPILERS: dict[str, tuple[str, str, dict[str, str]]] = {
        "cpp17": ("gcc-13.2.0", "C++17 (GCC 13.2.0)", {"options": "warning,optimize,c++17"}),
        "cpp20": ("gcc-13.2.0", "C++20 (GCC 13.2.0)", {"options": "warning,optimize,c++20"}),
        "python3": ("cpython-3.13.18", "Python (3.13.18)", {}),
        "java": ("openjdk-jdk-21+35", "Java (OpenJDK 21+35)", {}),
    }

    def __init__(
        self,
        *,
        base_url: str = "https://wandbox.org/api",
        enabled: bool = True,
        timeout_seconds: float = 15.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.enabled = enabled
        self.timeout = httpx.Timeout(
            connect=8.0,
            read=timeout_seconds,
            write=10.0,
            pool=8.0,
        )
        self.transport = transport

    async def get_languages(self) -> list[ProviderLanguageInfo]:
        return [
            ProviderLanguageInfo(
                key=key,
                display_name=key.upper(),
                version_label=self.PINNED_COMPILERS[key][1],
                available=self.enabled,
            )
            for key in CANONICAL_LANGUAGES
        ]

    async def execute_case(
        self,
        *,
        language: str,
        source_code: str,
        stdin: str,
        cpu_time_limit_s: float = 5.0,
        memory_limit_kb: int = 262144,
    ) -> ProviderExecutionResult:
        del cpu_time_limit_s, memory_limit_kb
        if not self.enabled:
            raise ProviderInfrastructureError(
                "Wandbox fallback provider is disabled in backend configuration.",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        key = normalize_language_key(language)
        if key not in self.PINNED_COMPILERS:
            raise ProviderInfrastructureError(
                f"Language '{language}' is not supported by Wandbox.",
                provider=self.name,
                status_code=400,
                may_have_executed=False,
            )

        compiler_id, version_label, extra = self.PINNED_COMPILERS[key]
        prepared_code = source_code
        if key == "java":
            # Wandbox saves primary source into prog.java, where `public class Main` fails javac filename rule
            prepared_code = JAVA_PUBLIC_MAIN_RE.sub("class Main", source_code)

        payload: dict[str, Any] = {
            "compiler": compiler_id,
            "code": prepared_code,
            "stdin": stdin,
            **extra,
        }

        try:
            async with httpx.AsyncClient(
                timeout=self.timeout,
                transport=self.transport,
                headers={
                    "User-Agent": "ForceCode/0.7 (remote code execution client)",
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                },
            ) as client:
                response = await client.post(f"{self.base_url}/compile.json", json=payload)
        except httpx.ConnectTimeout as exc:
            raise ProviderInfrastructureError(
                "Connection timed out before reaching Wandbox.",
                provider=self.name,
                status_code=504,
                may_have_executed=False,
            ) from exc
        except httpx.ReadTimeout as exc:
            raise ProviderInfrastructureError(
                "Wandbox timed out while executing your code.",
                provider=self.name,
                status_code=504,
                may_have_executed=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ProviderInfrastructureError(
                f"Network error reaching Wandbox: {exc}",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            ) from exc

        if response.status_code == 429:
            raise ProviderInfrastructureError(
                "Wandbox rate limit reached (HTTP 429).",
                provider=self.name,
                status_code=429,
                is_rate_limited=True,
                may_have_executed=False,
            )

        if response.status_code >= 500 or response.status_code in (401, 403):
            raise ProviderInfrastructureError(
                f"Wandbox service unavailable (HTTP {response.status_code}).",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        try:
            data = response.json()
        except ValueError as exc:
            raise ProviderInfrastructureError(
                "Wandbox returned malformed JSON.",
                provider=self.name,
                status_code=502,
                may_have_executed=True,
            ) from exc

        if not isinstance(data, dict):
            raise ProviderInfrastructureError(
                "Wandbox returned an unexpected payload shape.",
                provider=self.name,
                status_code=502,
                may_have_executed=True,
            )

        compile_err = str(data.get("compiler_error") or data.get("compiler_message") or "")[:MAX_STREAM_CHARS]
        prog_out = str(data.get("program_output") or "")[:MAX_STREAM_CHARS]
        prog_err = str(data.get("program_error") or "")[:MAX_STREAM_CHARS]
        signal_str = str(data.get("signal") or "")
        exit_status = str(data.get("status") if data.get("status") is not None else "")

        combined_infra = f"{compile_err}\n{prog_err}".lower()
        if (
            "oci runtime error" in combined_infra
            or "crun:" in combined_infra
            or "catatonit:" in combined_infra
            or "resource temporarily unavailable" in combined_infra
        ):
            raise ProviderInfrastructureError(
                "Wandbox container runtime is temporarily overloaded.",
                provider=self.name,
                status_code=503,
                may_have_executed=False,
            )

        if compile_err.strip() and not prog_out and not prog_err and exit_status not in ("0", ""):
            mapped_status = "compile_error"
            provider_desc = "Compilation Error"
        elif "killed" in signal_str.lower() or "sigxcpu" in signal_str.lower() or "sigkill" in signal_str.lower():
            mapped_status = "time_limit"
            provider_desc = f"Time Limit / Terminated ({signal_str})"
        elif exit_status not in ("0", "") or signal_str:
            mapped_status = "runtime_error"
            provider_desc = f"Runtime Error (exit {exit_status or signal_str})"
        else:
            mapped_status = "ok"
            provider_desc = "Executed"

        return ProviderExecutionResult(
            provider=self.name,
            language=key,
            language_version=version_label,
            status=mapped_status,
            stdout=prog_out,
            stderr=prog_err if not signal_str else (f"{prog_err}\nSignal: {signal_str}".strip()),
            compile_output=compile_err,
            time_ms=None,  # Wandbox does not report CPU time
            memory_kb=None,  # Wandbox does not report peak memory
            provider_status=provider_desc,
            truncated=len(prog_out) >= MAX_STREAM_CHARS or len(prog_err) >= MAX_STREAM_CHARS,
        )
