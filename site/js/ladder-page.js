import { Plot, plotRange, pointRadius } from "./plot.js";
import { realCurvePolyline, realPlotRange } from "./real-geometry.js";
import { montgomeryLadder, realMontgomeryLadder } from "./curve.js";
import { isValidModulus, isValidScalar } from "./page.js";

const STEP_MS = 1500;
function coordinate(x) {
  if (x === null) return "∞";
  if (Number.isInteger(x) && Math.abs(x) < 1e9) return String(x).replace("-", "−");
  return String(Number(x.toPrecision(6))).replaceAll("-", "−");
}

export function prepareRealLadderPlot(plot, curve, rows, description) {
  const points = [];
  for (const x of new Set(rows.flatMap(({u, v}) => [u, v]))) {
    if (x === null) continue;
    const y = curve.y(x);
    if (!Number.isFinite(y)) throw new RangeError("Недостаточно точности для отображения точки.");
    points.push([x,y]);
    if (y !== 0) points.push([x,-y]);
  }
  const range = realPlotRange(curve, points);
  const bounds = Object.values(range);
  if (bounds.some(v => !Number.isFinite(v) || Math.abs(v) > 1e12) || range.xMax - range.xMin < 1e-10) {
    throw new RangeError("Точки выходят за пределы масштаба графика. Измените параметры.");
  }
  plot.render({ range, curveLines: [realCurvePolyline(curve, range)], caption: "Кривая Монтгомери над ℝ", description });
  return points;
}

function operationName(op, previous, isLeft) {
  if (!op?.real) return op?.name ?? "–";
  if (op.name === "S") return `S(${coordinate(previous.u)}, ${coordinate(previous.v)})`;
  return `D(${coordinate(isLeft ? previous.u : previous.v)})`;
}
const pair = row => `(${coordinate(row.u)}, ${coordinate(row.v)})`;

function calculation(op) {
  if (op.bottom === undefined) return op.name + " = " + coordinate(op.value);
  if (!op.bottom) return op.name + " → ∞ (знаменатель равен 0)";
  if (op.real) return `${op.name} ≈ (${coordinate(op.top)}) / (${coordinate(op.bottom)}) ≈ ${coordinate(op.value)}`;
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
  const real = get("main").dataset.op === "reals-mul";
  const binaryUrl = get("#binary").href;
  const description = "Кольца отмечают все точки с текущими абсциссами u и v.";
  get(".tool").replaceWith(get("#ladder").content.cloneNode(true));
  get("#binary").removeAttribute("aria-current");
  get("#x-only").setAttribute("aria-current", "page");
  get(".gw-crumbs [aria-current]").replaceChildren(...[...get("#x-only [data-short]").childNodes].map(node => node.cloneNode(true)));
  get("#parameters").onsubmit = event => event.preventDefault();
  const inputs = [...root.querySelectorAll("#parameters input")];
  const body = get(".ladder tbody");
  const bits = get("#bits");
  const details = get(".ladder-details");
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
    plot.showAbscissas(points, row.u, row.v);
    get("#u-value").textContent = "u = " + coordinate(row.u);
    get("#v-value").textContent = "v = " + coordinate(row.v);
    get("#counter").textContent = `Шаг ${i} из ${rows.length - 1}`;
    get("#prev").disabled = i === 0;
    get("#next").disabled = i === rows.length - 1;
    [...details.children].forEach((step, j) => step.classList.toggle("selected", j === i));
    [...body.rows].forEach((tr, j) => tr.classList.toggle("selected", j === i));
    [...bits.children].forEach((button, j) => button.setAttribute("aria-pressed", String(j + 1 === i)));
    if (!timer || i === rows.length - 1) pause();
  }

  function select(i) {
    pause();
    show(i);
  }

  function stepDetails(row, i) {
    const previous = rows[i - 1];
    const step = document.createElement("div");
    const progress = document.createElement("p");
    progress.textContent = `Шаг ${i} из ${rows.length - 1} · m = ${row.m} · ` +
      (previous ? `бит ${row.bit} · ${pair(previous)} → ${pair(row)}` : `начальная пара ${pair(row)}`);
    const registers = document.createElement("div");
    registers.className = "registers mono";
    const left = document.createElement("div");
    const right = document.createElement("div");
    register(left, "u = x([m]P)", row.u, row.left && { ...row.left, name: operationName(row.left, previous, true) });
    register(right, "v = x([m+1]P)", row.v, row.right && { ...row.right, name: operationName(row.right, previous, false) });
    registers.append(left, right);
    step.append(progress, registers);
    return step;
  }

  function render() {
    details.replaceChildren(...rows.map(stepDetails));
    body.replaceChildren();
    bits.replaceChildren();
    rows.forEach((row, i) => {
      const tr = body.insertRow();
      const jump = document.createElement("button");
      jump.className = "gw-chip";
      jump.textContent = i;
      jump.onclick = () => select(i);
      tr.insertCell().append(jump);
      const label = (op, arg) => op?.real ? (op.name === "S" ? "S(u,v)" : "D(" + arg + ")") : op?.name ?? "–";
      for (const text of [row.bit ?? "–", row.m, label(row.left, "u"), label(row.right, "v"), pair(row)]) {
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
    get("#binary").href = binaryUrl;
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
      if (!real && !isValidModulus(p)) throw new RangeError("Введите простое p от 3 до 4999.");
      if (!real && ![a,b].every(Number.isSafeInteger)) throw new RangeError("A и B должны быть целыми числами в безопасном диапазоне.");
      if (!isValidScalar(n)) throw new RangeError("Введите целое n по модулю до 2³¹ − 1 включительно.");
      const curve = form.create(values);
      let py;
      if (real) {
        rows = realMontgomeryLadder(curve, n, px);
        points = prepareRealLadderPlot(plot, curve, rows, description);
        py = curve.y(px);
      } else {
        rows = montgomeryLadder(curve, n, px);
        points = curve.points();
        plot.render({
          range: plotRange(p), points, pointRadius: pointRadius(p),
          caption: `Кривая Монтгомери над 𝔽${p}`, description,
        });
        py = points.find(([x]) => x === px)[1];
      }
      get("#summary .equation").innerHTML = form.equation({a: curve.A, b: curve.B}) +
        (real ? " над ℝ" : " над 𝔽<sub>" + p + "</sub>");
      get("#binary").search = new URLSearchParams({ ...values, py });
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      get("#error").textContent = error.message;
      return;
    }
    get("#error").textContent = "";
    for (const selector of panels) get(selector).hidden = false;
    const count = rows.length - 1;
    const result = rows.at(-1).u;
    get("#answer").textContent = `x([${n}]P) ${real && result !== null ? "≈" : "="} ${coordinate(result)}`;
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
