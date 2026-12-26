import { test } from "node:test";
import assert from "node:assert/strict";
import { montgomery, montgomeryLadder } from "../site/js/curve.js";

const curve = montgomery({ p: 29, A: 6 });

test("the x-only ladder reproduces every register pair in section 3.5", () => {
  const rows = montgomeryLadder(curve, 538, 9);
  assert.deepEqual(rows.map(({m,u,v}) => [m,u,v]), [
    [0,null,9],[1,9,25],[2,25,25],[4,9,null],[8,25,9],[16,9,25],
    [33,25,9],[67,25,25],[134,9,null],[269,9,null],[538,25,9],
  ], "both new registers must be computed from the old pair, including opposite points");
  assert.deepEqual(rows[1].right, {name:"D(9)",top:20,bottom:24,inv:23,value:25}, "D(9) uses the inverse of 24 modulo 29");
});

test("x-only multiplication agrees with full points including zero, torsion and negative scalars", () => {
  for (const c of [curve, montgomery({p:17,A:4,B:3}),montgomery({p:7,A:0})]) {
    for (const point of c.points()) {
      for (const n of [-13,-1,0,1,2,3,5,40,538,2147483647]) {
        const last = montgomeryLadder(c,n,point[0]).at(-1);
        assert.equal(last.u,c.multiply(n,point)?.[0] ?? null,`x([${n}](${point})) over F${c.p}`);
      }
    }
  }
});

test("invalid fields, singular curves and absent abscissas are rejected", () => {
  assert.throws(() => montgomeryLadder(montgomery({A:6,p:15}),1,9), /простое/);
  assert.throws(() => montgomeryLadder(montgomery({A:2,p:29}),1,9), /делиться/);
  assert.throws(() => montgomeryLadder(curve,1,3), /нет точки/);
});
