/**
 * @types/node@16 的 node:test 类型缺少 `before` / `after`（运行时 Node 16.17+ 已
 * 提供这两个 hook，类型定义是后来才补齐的）。本机 Node 16 测试真实跑这些 hook，
 * 这里只是补齐编译期声明，不改变任何运行时行为。
 */
declare module 'node:test' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function before(fn?: () => void | Promise<void>): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function after(fn?: () => void | Promise<void>): void;
}