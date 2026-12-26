import { Plot, plotRange, pointRadius } from "./plot.js";
import { montgomeryLadder } from "./curve.js";
import { isValidModulus, isValidScalar } from "./page.js";

const STEP_MS = 1500;
const coordinate = x => x ?? "∞";
const pair = row => `(${coordinate(row.u)}, ${coordinate(row.v)})`;

function calculation(op) {
  if (op.bottom === undefined) return op.name + " = " + coordinate(op.value);
  if (!op.bottom) return op.name + " → ∞ (знаменатель равен 0)";
  return `${op.name} ≡ ${op.top} / ${op.bottom} ≡ ${op.top} · ${op.inv} ≡ ${op.value}`;
}

function register(element, title, value, op) {
  const heading = document.createElement("strong");
  heading.textContent = title + " = " + coordinate(value);
  element.replaceChildren(heading);
  if (!op) return;
  const formula = document.createElement("p");
  formula.textContent = op.name.startsWith("D")
    ? "D(t) = (t² − 1)² / (4t(t² + At + 1))"
    : "S(u,v) = (uv − 1)² / (x(P)·(u − v)²)";
  element.append(formula, calculation(op));
}

export function startLadder(root, form, params) {
  const get = selector => root.querySelector(selector);
  get(".tool").replaceWith(get("#ladder").content.cloneNode(true));
  get("#binary").removeAttribute("aria-current");
  get("#x-only").setAttribute("aria-current", "page");
  get(".gw-crumbs [aria-current]").replaceChildren(...[...get("#x-only").childNodes].map(node => node.cloneNode(true)));
  get("#parameters").onsubmit = event => event.preventDefault();
  const inputs = [...root.querySelectorAll("#parameters input")];
  const body = get(".ladder tbody");
  const bits = get("#bits");
  const plot = new Plot(get("#plot"));
  let timer, rows, current, points;

  function pause() {
    clearInterval(timer);
    timer = null;
    get("#play").textContent = current === rows?.length - 1 ? "Повторить" : "Пуск";
  }

  function show(i) {
    current = i;
    const row = rows[i];
    const previous = rows[i - 1];
    plot.showAbscissas(points, row.u, row.v);
    get("#u-value").textContent = "u = " + coordinate(row.u);
    get("#v-value").textContent = "v = " + coordinate(row.v);
    get("#counter").textContent = `Шаг ${i} из ${rows.length - 1}`;
    get("#prev").disabled = i === 0;
    get("#next").disabled = i === rows.length - 1;
    get("#progress").textContent = `Шаг ${i} из ${rows.length - 1} · m = ${row.m} · ` +
      (previous ? `бит ${row.bit} · ${pair(previous)} → ${pair(row)}` : `начальная пара ${pair(row)}`);
    register(get("#left"), "u = x([m]P)", row.u, row.left);
    register(get("#right"), "v = x([m+1]P)", row.v, row.right);
    [...body.rows].forEach((tr, j) => tr.classList.toggle("selected", j === i));
    [...bits.children].forEach((button, j) => button.setAttribute("aria-pressed", String(j + 1 === i)));
    if (!timer || i === rows.length - 1) pause();
  }

  function select(i) {
    pause();
    show(i);
  }

  function render() {
    body.replaceChildren();
    bits.replaceChildren();
    rows.forEach((row, i) => {
      const tr = body.insertRow();
      const jump = document.createElement("button");
      jump.className = "gw-chip";
      jump.textContent = i;
      jump.onclick = () => select(i);
      tr.insertCell().append(jump);
      for (const text of [row.bit ?? "–", row.m, row.left?.name ?? "–", row.right?.name ?? "–", pair(row)]) {
        tr.insertCell().textContent = text;
      }
      if (!i) return;
      const bit = jump.cloneNode();
      bit.textContent = row.bit;
      bit.setAttribute("aria-label", `Шаг ${i}, бит ${row.bit}`);
      bit.onclick = () => select(i);
      bits.append(bit);
    });
    select(1);
  }

  function update() {
    pause();
    get("#binary").href = "montgomery-mul.html";
    const panels = ["#run", "#summary", "#answer", "#player"];
    for (const selector of panels) get(selector).hidden = true;
    get("#plot").replaceChildren();
    const values = Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber]));
    const { a, b, p, px, n } = values;
    for (const chip of root.querySelectorAll(".ladder a.gw-chip")) {
      const preset = new URL(chip.href).searchParams;
      const matches = inputs.every(input => preset.get(input.name) === input.value);
      chip.setAttribute("aria-current", String(matches));
    }
    try {
      if (!isValidModulus(p)) throw new RangeError("Введите простое p от 3 до 4999.");
      if (![a,b].every(Number.isSafeInteger)) throw new RangeError("A и B должны быть целыми числами в безопасном диапазоне.");
      if (!isValidScalar(n)) throw new RangeError("Введите целое n по модулю до 2³¹ − 1 включительно.");
      const curve = form.create(values);
      rows = montgomeryLadder(curve, n, px);
      points = curve.points();
      plot.render({
        range: plotRange(p), points, pointRadius: pointRadius(p),
        caption: `Кривая Монтгомери над 𝔽${p}`,
        description: "Кольца отмечают все точки с текущими абсциссами u и v.",
      });
      get("#summary .equation").innerHTML = form.equation({a: curve.A, b: curve.B}) + " над 𝔽<sub>" + p + "</sub>";
      get("#binary").onclick = () => {
        const point = curve.points().find(([x]) => x === px);
        get("#binary").search = new URLSearchParams({ ...values, py: point[1] });
      };
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      get("#binary").onclick = null;
      get("#error").textContent = error.message;
      return;
    }
    get("#error").textContent = "";
    for (const selector of panels) get(selector).hidden = false;
    const count = rows.length - 1;
    get("#answer").textContent = `x([${n}]P) = ${coordinate(rows.at(-1).u)}`;
    get("#cost").textContent = `${count} удв. + ${count} дифф. слож. · ${2 * count} операций` +
      (n < 0 ? " · x(−P) = x(P), биты взяты для |n|" : "");
    render();
  }

  get("#play").onclick = () => {
    if (timer) return pause();
    if (current === rows.length - 1) show(0);
    get("#play").textContent = "Пауза";
    timer = setInterval(() => show(current + 1), STEP_MS);
  };
  get("#reset").onclick = () => select(0);
  get("#prev").onclick = () => select(current - 1);
  get("#next").onclick = () => select(current + 1);
  for (const input of inputs) {
    if (params.has(input.name)) input.value = params.get(input.name);
    input.oninput = update;
  }
  update();
}
