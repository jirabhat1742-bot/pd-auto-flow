#!/usr/bin/env python3
"""Crawl a website and report broken internal links.

Example:
    python tools/link_checker.py https://example.com --output link-report.json

Install:
    python -m pip install requests beautifulsoup4
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from collections import deque
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable
from urllib.parse import urldefrag, urljoin, urlparse, urlunparse
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup
from requests import Response
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry


SKIP_SCHEMES = {"data", "javascript", "mailto", "tel", "sms", "whatsapp"}
HTML_CONTENT_TYPES = ("text/html", "application/xhtml+xml")


@dataclass
class LinkResult:
    source: str
    url: str
    status: int | None
    final_url: str | None
    error: str | None

    @property
    def is_404(self) -> bool:
        return self.status == 404

    @property
    def is_broken(self) -> bool:
        return self.error is not None or self.status is None or self.status >= 400


def normalize_url(raw_url: str, base_url: str) -> str | None:
    """Resolve, remove fragments, and normalize a URL for crawling."""
    absolute = urljoin(base_url, raw_url.strip())
    without_fragment, _ = urldefrag(absolute)
    parsed = urlparse(without_fragment)

    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return None

    hostname = (parsed.hostname or "").lower()
    if not hostname:
        return None

    port = parsed.port
    netloc = hostname
    if port and not ((parsed.scheme == "http" and port == 80) or (parsed.scheme == "https" and port == 443)):
        netloc = f"{hostname}:{port}"

    path = parsed.path or "/"
    return urlunparse((parsed.scheme.lower(), netloc, path, "", parsed.query, ""))


def is_same_domain(url: str, root_hostname: str) -> bool:
    hostname = (urlparse(url).hostname or "").lower()
    return hostname == root_hostname or hostname.endswith(f".{root_hostname}")


def make_session() -> requests.Session:
    retry = Retry(
        total=2,
        backoff_factor=0.3,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=frozenset({"GET", "HEAD"}),
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry)
    session = requests.Session()
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    session.headers.update(
        {
            "User-Agent": "PD-Auto-FLOW-LinkChecker/1.0 (+https://github.com/jirabhat1742-bot/pd-auto-flow)",
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        }
    )
    return session


def build_robots(start_url: str, session: requests.Session) -> RobotFileParser:
    parsed = urlparse(start_url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    robots = RobotFileParser()
    robots.set_url(robots_url)
    try:
        response = session.get(robots_url, timeout=10)
        if response.ok:
            robots.parse(response.text.splitlines())
        else:
            robots.parse([])
    except requests.RequestException:
        robots.parse([])
    return robots


def extract_links(html: str, page_url: str) -> Iterable[str]:
    soup = BeautifulSoup(html, "html.parser")
    for anchor in soup.find_all("a", href=True):
        target = normalize_url(str(anchor["href"]), page_url)
        if target:
            yield target


def fetch(session: requests.Session, url: str) -> Response:
    """GET a URL so redirects and servers that reject HEAD are handled correctly."""
    return session.get(url, timeout=20, allow_redirects=True)


def write_report(results: list[LinkResult], output_path: Path) -> None:
    payload = [asdict(result) | {"is_404": result.is_404, "is_broken": result.is_broken} for result in results]
    if output_path.suffix.lower() == ".csv":
        with output_path.open("w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(file, fieldnames=payload[0].keys() if payload else ["source", "url", "status", "final_url", "error"])
            writer.writeheader()
            writer.writerows(payload)
        return

    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def crawl(start_url: str, max_pages: int, delay: float, ignore_robots: bool) -> list[LinkResult]:
    normalized_start = normalize_url(start_url, start_url)
    if not normalized_start:
        raise ValueError("กรุณาระบุ URL ที่ขึ้นต้นด้วย http:// หรือ https://")

    root_hostname = (urlparse(normalized_start).hostname or "").lower()
    session = make_session()
    robots = build_robots(normalized_start, session) if not ignore_robots else None
    queue: deque[str] = deque([normalized_start])
    queued = {normalized_start}
    visited: set[str] = set()
    results: list[LinkResult] = []

    while queue and len(visited) < max_pages:
        page_url = queue.popleft()
        if page_url in visited:
            continue
        visited.add(page_url)

        if robots and not robots.can_fetch(session.headers["User-Agent"], page_url):
            print(f"ข้ามตาม robots.txt: {page_url}", file=sys.stderr)
            continue

        try:
            response = fetch(session, page_url)
        except requests.RequestException as error:
            results.append(LinkResult(page_url, page_url, None, None, str(error)))
            continue

        content_type = response.headers.get("content-type", "").lower()
        if response.status_code >= 400:
            results.append(LinkResult(page_url, page_url, response.status_code, response.url, None))
            continue
        if not any(content_type.startswith(kind) for kind in HTML_CONTENT_TYPES):
            continue

        for target_url in extract_links(response.text, response.url):
            if not is_same_domain(target_url, root_hostname):
                continue
            try:
                target_response = fetch(session, target_url)
                result = LinkResult(
                    source=response.url,
                    url=target_url,
                    status=target_response.status_code,
                    final_url=target_response.url,
                    error=None,
                )
            except requests.RequestException as error:
                result = LinkResult(source=response.url, url=target_url, status=None, final_url=None, error=str(error))

            results.append(result)
            if target_response_is_html(result, target_response if "target_response" in locals() else None):
                if target_url not in visited and target_url not in queued and result.status is not None and result.status < 400:
                    queue.append(target_url)
                    queued.add(target_url)
            if delay:
                time.sleep(delay)
            if "target_response" in locals():
                del target_response

        print(f"สแกนแล้ว {len(visited)}/{max_pages}: {response.url}", file=sys.stderr)

    return results


def target_response_is_html(result: LinkResult, response: Response | None) -> bool:
    if response is None or result.status is None or result.status >= 400:
        return False
    content_type = response.headers.get("content-type", "").lower()
    return any(content_type.startswith(kind) for kind in HTML_CONTENT_TYPES)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="สแกนลิงก์ภายในโดเมนและรายงานลิงก์เสีย")
    parser.add_argument("domain", help="URL เริ่มต้น เช่น https://example.com")
    parser.add_argument("--max-pages", type=int, default=1000, help="จำนวนหน้า HTML สูงสุดที่ crawl (ค่าเริ่มต้น: 1000)")
    parser.add_argument("--delay", type=float, default=0.1, help="เวลาหน่วงระหว่าง request เป็นวินาที (ค่าเริ่มต้น: 0.1)")
    parser.add_argument("--output", type=Path, default=Path("link-report.json"), help="ไฟล์รายงาน .json หรือ .csv")
    parser.add_argument("--ignore-robots", action="store_true", help="ไม่ใช้ robots.txt (ใช้เฉพาะเมื่อได้รับอนุญาตจากเจ้าของเว็บ)")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        results = crawl(args.domain, args.max_pages, args.delay, args.ignore_robots)
    except (ValueError, requests.RequestException) as error:
        print(f"เกิดข้อผิดพลาด: {error}", file=sys.stderr)
        return 2

    write_report(results, args.output)
    broken = [result for result in results if result.is_broken]
    not_found = [result for result in results if result.is_404]

    print(f"ตรวจสอบลิงก์ทั้งหมด: {len(results)}")
    print(f"พบ 404 Not Found: {len(not_found)}")
    print(f"พบลิงก์ผิดพลาดทั้งหมด: {len(broken)}")
    print(f"บันทึกรายงาน: {args.output}")

    for result in not_found:
        print(f"404: {result.url} (พบจาก {result.source})")

    return 1 if broken else 0


if __name__ == "__main__":
    raise SystemExit(main())
