"""Sample the local production app. See performance.md for the fixture and protocol."""
import json
import os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3098"
ROUTES = {"landing": "/", "expense": "/expenses/new?groupId=example"}
# Numeric timing samples only. Avoid collecting request bodies, headers or cookies.
resources = """() => {
  const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
  return {requests: entries.length, transfer: entries.reduce((n,e)=>n+e.transferSize,0),
    jsEncoded: entries.filter(e=>new URL(e.name).pathname.endsWith('.js')).reduce((n,e)=>n+e.encodedBodySize,0)};
}"""
frames = """() => new Promise(resolve => {
  let start, previous, gaps=[];
  requestAnimationFrame(function frame(t) {
    if (start === undefined) start=t;
    if (previous !== undefined) gaps.push(t-previous);
    previous=t;
    window.scrollTo(0, (t-start)*2);
    if (t-start < 500) requestAnimationFrame(frame);
    else resolve({pixels: scrollY, gapsMs: gaps.map(x=>Math.round(x*10)/10)});
  });
})"""


def sample(browser, route):
    context = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    if route == "expense":
        context.add_cookies([{"name": "authjs.session-token", "value": os.environ["SPLIT_PERF_SESSION"], "url": BASE}])
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    page.add_init_script("""window.inputFrames = [];
      addEventListener('input', e => {const t = e.timeStamp;
        requestAnimationFrame(() => requestAnimationFrame(() => inputFrames.push(performance.now()-t)));
      }, true);""")
    response = page.goto(BASE + ROUTES[route])
    assert response.status == 200
    element = page.locator("#expense-amount" if route == "expense" else "h1")
    element.wait_for(state="visible")
    visible_ms = round(page.evaluate("performance.now()"))
    page.wait_for_load_state("networkidle")
    result = page.evaluate(resources)
    result["visibleMs"] = visible_ms
    if route == "expense":
        element.press_sequentially("123.45", delay=100)
        page.wait_for_function("inputFrames.length >= 5")
        assert element.input_value() == "123.45"
        result["inputToSecondFrameMs"] = page.evaluate("inputFrames.map(x=>Math.round(x))")
    page.evaluate("scrollTo(0,0)")
    result["scroll"] = page.evaluate(frames)
    assert result["scroll"]["pixels"] > 0
    context.close()
    return result


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for route in ROUTES:
            sample(browser, route)
        runs = [{route: sample(browser, route) for route in ROUTES} for _ in range(5)]
        print(json.dumps({"chromium": browser.version, "runs": runs}, indent=2))
        browser.close()
