import { test } from "node:test";
import assert from "node:assert/strict";
import { installFakeDocument } from "./fake-dom.js";
import { Plot, plotRange, ticks } from "../site/js/plot.js";

test("ticks follow flot's 0.3·√pixels rule: step 10 for p = 97 on a 600 px plot", () => {
  assert.deepEqual(ticks(0, 96, 556), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90], "original page shows 0..90 every 10 for p = 97");
});

test("step 5 for the toy curve p = 29", () => {
  assert.deepEqual(ticks(0, 28, 556), [0, 5, 10, 15, 20, 25], "28 / (0.3·√556) ≈ 3.96 rounds to the nice step 5");
});

test("ladder rings follow both signs, shared x and infinity without retaining the previous step", () => {
  const container = installFakeDocument()("div");
  const plot = new Plot(container);
  const points = [[9,8],[9,21],[25,12],[25,17]];
  plot.render({range:plotRange(29), points, caption:"P", description:"x"});
  const rings = name => container.byClass("guide-" + name).flatMap(group => group.findAll(n => n.tagName === "CIRCLE"));
  plot.showAbscissas(points,9,25);
  assert.deepEqual(rings("u").map(r => r.getAttribute("cy")), points.slice(0,2).map(pt => String(plot.toPixel(pt)[1])), "оба знака y при x = 9");
  assert.equal(rings("v").length,2,"при x = 25 обе точки возможны");
  plot.showAbscissas(points,25,25);
  assert.ok(+rings("v")[0].getAttribute("r") > +rings("u")[0].getAttribute("r"),"при u = v видны оба кольца");
  plot.showAbscissas(points,9,null);
  assert.equal(rings("v").length,0,"бесконечность не имеет конечных координат");
  assert.equal(rings("u").length,2,"от прежних шагов не должно оставаться колец");
});
