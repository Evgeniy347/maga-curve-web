import { test } from "node:test";
import assert from "node:assert/strict";
import { montgomery, montgomeryLadder, realMontgomery, realMontgomeryLadder } from "../site/js/curve.js";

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

test("real x-only steps agree with both neighbouring multiples on either branch", () => {
  for (const [A,B,x] of [[6,1,-3],[6,4,-1.5],[0.5,2,1.25],[6,1,0.5]]) {
    const c = realMontgomery({A,B});
    for (const n of [0,-3,5,13,27]) {
      for (const {m,u,v} of realMontgomeryLadder(c,n,x)) {
        for (const [index,value] of [[m,u],[m+1,v]]) {
          const point = c.multiply(index,[x,c.y(x)]);
          if (point === null) assert.equal(value,null,"нулевой множитель даёт ∞");
          else assert.ok(value !== null && Math.abs(value-point[0]) < 1e-7 * Math.max(1,Math.abs(value)),
            `x([${index}]P) для A=${A}, B=${B}, x=${x} должен совпасть с бинарным методом`);
        }
      }
    }
  }
});

test("zero and infinity remain distinct in the real ladder", () => {
  const c = realMontgomery({A:6});
  assert.deepEqual(realMontgomeryLadder(c,4,-1).map(({u,v}) => [u,v]),
    [[null,-1],[-1,0],[0,-1],[null,-1]], "x = −1 даёт точку порядка 4");
  assert.equal(realMontgomeryLadder(c,2,0).at(-1).u,null,"удвоение (0,0) даёт ∞");
  assert.equal(realMontgomeryLadder(c,2,-3).at(-1).u,2/3,"D(−3) = 64 / 96");
  assert.equal(realMontgomeryLadder(c,3,-3).at(-1).u,-27/121,"S(−3,2/3) = −27/121");
});

test("the real ladder rejects a singular curve and an x outside the real locus", () => {
  assert.throws(() => realMontgomeryLadder(realMontgomery({A:2}),5,3),/≠/);
  assert.throws(() => realMontgomeryLadder(realMontgomery({A:6}),5,-0.1),/нет действительной/);
  assert.throws(() => realMontgomeryLadder(realMontgomery({A:6,B:0}),5,3),/положительное/);
});
