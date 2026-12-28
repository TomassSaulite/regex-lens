const examples = [
  ["Date", String.raw`^\d{4}-\d{2}-\d{2}$`, "", "2024-1-05"],
  ["Email", "^[a-z]+@[a-z]+\\.(com|org)$", "i", "bob@site.net"],
  ["Password", "^(?=.*\\d)[a-z\\d]{8,}$", "", "password"],
  ["File name", "^.*\\.(jpg|jpeg|png)$", "i", "photo.gif"],
  [
    "Logs",
    "\\btrace_id=[0-9a-f]{16}\\b",
    "",
    "trace_id=bad!\nretry trace_id=01abcdef2345678X",
  ],
  ["Unicode", "^\\p{L}+$", "u", "Zoë2"],
];
const el = (id) => document.getElementById(id);
const fields = ["pattern", "flags", "input"].map(el);
const url = URL.createObjectURL(
  new Blob([workerCode], { type: "text/javascript" }),
);
let worker,
  timer,
  selected = 0,
  output = "";
function show(state, view, detail = "", ok = false) {
  el("state").textContent = state;
  el("state").dataset.kind = ok ? "ok" : "";
  el("view").textContent = view;
  el("detail").textContent = detail;
  el("detail").hidden = !detail;
  output = [view, detail].filter(Boolean).join("\n");
  el("copy").disabled = !output;
}
function display({ error, result: r, view }) {
  if (error) return show("Invalid regex", "", error);
  if (r.matched)
    return show(
      "Matched",
      view,
      "The native JavaScript engine accepted this input.",
      true,
    );
  if (!r.explained)
    return show(
      "No explanation",
      "",
      {
        unsupported: "This pattern or starting position is unsupported.",
        "too-complex": "The matcher reached its step limit.",
        disagreement: "The interpreter and JavaScript engine disagreed.",
      }[r.reason],
    );
  const caret = view.lastIndexOf("\n");
  if (caret < 0) return show("No match", "", view);
  const left = view.slice(caret + 1).indexOf("^");
  show("Stopped at index " + r.index, view.slice(0, caret), r.message);
  const marker = document.createElement("span");
  marker.textContent = "\n" + " ".repeat(left) + "^";
  el("view").append(marker);
  const hint = document.createElement("small");
  hint.textContent =
    "Pattern  " +
    [...new Set(r.expected.map((e) => e.requirement || e.source))].join(
      "  |  ",
    );
  el("detail").append(hint);
  output = view;
}
function update() {
  clearTimeout(timer);
  worker?.terminate();
  const [pattern, flags, input] = fields.map((x) => x.value);
  const q = JSON.stringify;
  el("code").textContent =
    'import { why, format } from "@sauliskalns/why-no-match";\n\nconst pattern = new RegExp(' +
    q(pattern) +
    ", " +
    q(flags) +
    ");\nconst input = " +
    q(input) +
    ";\nconsole.log(format(why(pattern, input), input));";
  show("Checking…", "");
  timer = setTimeout(() => {
    const w = (worker = new Worker(url));
    function finish(fn) {
      if (w !== worker) return;
      clearTimeout(timer);
      worker = undefined;
      w.terminate();
      fn();
    }
    w.onmessage = (e) => finish(() => display(e.data));
    w.onerror = () =>
      finish(() =>
        show("Worker error", "", "The browser could not run this check."),
      );
    w.postMessage({ pattern, flags, input });
    timer = setTimeout(
      () =>
        finish(() =>
          show(
            "Timed out",
            "",
            "Stopped after two seconds. Try a shorter input or a simpler pattern.",
          ),
        ),
      2000,
    );
  }, 90);
}
function load(index) {
  selected = index;
  fields.forEach((field, i) => (field.value = examples[index][i + 1]));
  document
    .querySelectorAll("nav button")
    .forEach((button, i) =>
      button.setAttribute("aria-pressed", String(index === i)),
    );
  update();
}
examples.forEach(([name], i) => {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => load(i);
  document.querySelector("nav").append(button);
});
for (const field of fields) {
  field.spellcheck = false;
  field.autocapitalize = "off";
  field.autocomplete = "off";
  field.oninput = update;
}
el("reset").onclick = () => load(selected);
for (const [id, get] of [
  ["copy", () => output],
  ["copyCode", () => el("code").textContent],
]) {
  const button = el(id),
    label = button.textContent;
  let reset;
  button.onclick = async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(get());
      button.textContent = "Copied";
    } catch {
      window.prompt("Copy this text", get());
    }
    reset = setTimeout(() => (button.textContent = label), 1500);
  };
}
load(0);
