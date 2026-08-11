from __future__ import annotations

from dataclasses import dataclass
from urllib.request import Request, urlopen


class HttpClient:
    def get(self, url: str) -> str:
        raise NotImplementedError


@dataclass
class UrllibHttpClient(HttpClient):
    timeout_seconds: float = 15.0

    def get(self, url: str) -> str:
        request = Request(url, headers={"User-Agent": "DhoondlaiBot/0.1"})
        with urlopen(request, timeout=self.timeout_seconds) as response:
            return response.read().decode("utf-8")


@dataclass
class FixtureHttpClient(HttpClient):
    fixtures: dict[str, str]

    def get(self, url: str) -> str:
        if url not in self.fixtures:
            raise RuntimeError(f"fixture not found for {url}")
        return self.fixtures[url]
