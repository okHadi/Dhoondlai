from __future__ import annotations

import time
import json
from dataclasses import dataclass, field
from urllib.parse import urlparse
from urllib.error import HTTPError
from urllib.request import Request, urlopen


@dataclass(frozen=True)
class HttpResponse:
    requested_url: str
    final_url: str
    status: int
    body: str
    content_type: str | None = None


class HttpClient:
    def get_response(self, url: str, headers: dict[str, str] | None = None) -> HttpResponse:
        raise NotImplementedError

    def get(self, url: str) -> str:
        return self.get_response(url).body

    def post_json(self, url: str, payload: dict[str, object], headers: dict[str, str] | None = None) -> HttpResponse:
        raise NotImplementedError


@dataclass
class UrllibHttpClient(HttpClient):
    timeout_seconds: float = 20.0
    user_agent: str = "DhoondlaiBot/1.0 (+https://dhoondlai.com/methodology)"
    min_delay_seconds: float = 0.4
    _last_request_at: dict[str, float] = field(default_factory=dict)

    def get_response(self, url: str, headers: dict[str, str] | None = None) -> HttpResponse:
        host = urlparse(url).netloc
        elapsed = time.monotonic() - self._last_request_at.get(host, 0)
        if elapsed < self.min_delay_seconds:
            time.sleep(self.min_delay_seconds - elapsed)
        request_headers = {"User-Agent": self.user_agent, "Accept": "text/html,application/xhtml+xml"}
        request_headers.update(headers or {})
        request = Request(url, headers=request_headers)
        try:
            response_context = urlopen(request, timeout=self.timeout_seconds)
        except HTTPError as error:
            # A bounded 404 response is useful to terminate path-based
            # pagination. Other HTTP failures remain hard failures.
            if error.code != 404:
                raise
            self._last_request_at[host] = time.monotonic()
            return HttpResponse(
                requested_url=url,
                final_url=error.geturl(),
                status=error.code,
                content_type=error.headers.get_content_type() if error.headers else None,
                body=error.read(250_000).decode("utf-8", errors="replace"),
            )
        with response_context as response:
            self._last_request_at[host] = time.monotonic()
            return HttpResponse(
                requested_url=url,
                final_url=response.geturl(),
                status=response.status,
                content_type=response.headers.get_content_type(),
                body=response.read(6_000_000).decode("utf-8", errors="replace"),
            )

    def post_json(self, url: str, payload: dict[str, object], headers: dict[str, str] | None = None) -> HttpResponse:
        host = urlparse(url).netloc
        elapsed = time.monotonic() - self._last_request_at.get(host, 0)
        if elapsed < self.min_delay_seconds:
            time.sleep(self.min_delay_seconds - elapsed)
        request_headers = {"User-Agent": self.user_agent, "Accept": "application/json", "Content-Type": "application/json"}
        request_headers.update(headers or {})
        request = Request(
            url,
            data=json.dumps(payload, separators=(",", ":")).encode("utf-8"),
            headers=request_headers,
            method="POST",
        )
        with urlopen(request, timeout=self.timeout_seconds) as response:
            self._last_request_at[host] = time.monotonic()
            return HttpResponse(
                requested_url=url,
                final_url=response.geturl(),
                status=response.status,
                content_type=response.headers.get_content_type(),
                body=response.read(6_000_000).decode("utf-8", errors="replace"),
            )


@dataclass
class FixtureHttpClient(HttpClient):
    fixtures: dict[str, str]

    def get_response(self, url: str, headers: dict[str, str] | None = None) -> HttpResponse:
        del headers
        if url not in self.fixtures:
            raise RuntimeError(f"fixture not found for {url}")
        return HttpResponse(requested_url=url, final_url=url, status=200, content_type="text/html", body=self.fixtures[url])
