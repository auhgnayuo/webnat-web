# Webnat

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Webnat 是一个用于 Web 与 Native 之间通信的 TypeScript 库。支持多种通信模式，支持 iOS、macOS、Android 和 HarmonyOS 平台。

## 特性

- **多平台支持** - 支持 iOS、Android 和 HarmonyOS
- **iframe 支持** - 自动处理主框架和 iframe 之间的消息转发
- **三种通信模式** - 支持双向的原始消息、广播消息和方法调用（RPC）
- **超时和取消** - 内置超时控制和主动取消机制

## 安装

```bash
# npm
npm install webnat

# yarn
yarn add webnat

# pnpm
pnpm add webnat
```

或在 `package.json` 中添加：

```json
{
  "dependencies": {
    "webnat": "2.1.0"
  }
}
```

## 相关项目

Webnat 需要配合 Native 端实现使用：

| 平台 | 仓库 |
|------|------|
| iOS / macOS (Swift) | [webnat-darwin](https://github.com/auhgnayuo/webnat-darwin) |
| Android (Kotlin) | [webnat-android](https://github.com/auhgnayuo/webnat-android) |
| HarmonyOS (ArkTS) | [webnat-ohos](https://github.com/auhgnayuo/webnat-ohos) |

## 2.0.1 数据约定与迁移（2.1.0 未变）

2.0.1（2.1.0 行为不变）开始区分字段缺失与显式 JSON null。已发布的 2.0.0 合同 v1 保持不变。

业务参数、方法结果及通知只支持 JSON 兼容数据：`null`、`string`、`boolean`、有限 `number`、
普通字符串键对象和数组，可递归嵌套。`Param` 支持只读数组，并允许对象属性 / 数组元素中的 `undefined`。
顶层 `undefined` 表示字段缺失，显式 `null` 保留；对象中的 `undefined` 属性递归省略，数组中的 `undefined` / 空位转为 `null`。
方法 handler 可以不返回结果，此时远程调用 resolve 为 undefined。

拒绝 NaN / Infinity、Date、Map、Set、类实例、函数、BigInt、循环引用、
Symbol 键、访问器及对象隐藏字段。不调用 toJSON / toString 兜底，也不会将非法值改写为 null / 空对象。
JSON 对象请使用普通记录而不是 Map；自定义对象需要显式转换，数组中的空位置请显式填 null。

```typescript
import type { Param } from 'webnat';
const param: Param = { nickname: null, items: [1, null, 3] };
```

发送 / 接收分别通过独立的 `toJsonValue` / `fromJsonValue` 工具进行验证与复制。
JSON 数字仍遵循 JavaScript number 的精度限制，精确的大整数应在业务协议中使用字符串。

所有通道——JSON 字符串、iOS / macOS 对象桥、iframe 发送 / 接收 / 转发——都执行同一约定。
发送的是规范的普通协议字典，Message 类实例不会直接交给传输层。
非法发送数据抛出 SERIALIZATION_FAILED(-1012)；iframe 也在源页面立即失败，不再等待父页面失败后的超时。
非法接收数据拒绝整条消息。Date 等非法方法结果会回复序列化错误。

### 测试

`npm test` 执行 TypeScript 正反例类型检查及全部单元 / 通道测试；`npm run build` 验证 ESM / CommonJS / 声明文件。
真实 Electron＋Web（含 iframe）互通测试在 Electron 仓库运行，见该仓库的 `npm run test:interop`。

## 基本使用

### 1. 初始化

```typescript
import webnat from 'webnat';
```

### 2. 发送和接收消息

```typescript
// 发送原始消息
webnat.raw("param");
webnat.raw({ param: "param" });

// 监听原始消息
webnat.onRaw((param) => {
  console.log('raw:', param);
});

// 广播消息
webnat.broadcast('name', null);
webnat.broadcast('name', 'param');
webnat.broadcast('name', { param: 'param' });

// 监听广播消息
webnat.onBroadcast('name', (param) => {
  console.log('broadcast:', param);
});

// 流式监听广播消息（使用 async/await）
for await (const param of webnat.listenBroadcast('name')) {
  console.log('broadcast:', param);
}

// 调用 Native 方法
const result = await webnat.method(
  {
    method: 'getUserInfo',
    param: { userId: 123 }
  },
  { timeout: 5000 }
);
console.log('User info:', result);

// 注册方法供 Native 调用
webnat.onMethod('getUserInfo', async (param, signal, notify) => {
  // 可以发送途中的通知（如进度更新）
  notify({ progress: 50 });

  const result = await doSomething();
  return result;
});
```

## 协议

本项目采用 MIT 协议开源。

## 共享回归契约

五端自动消费同一份版本化报文 / 错误解析样例。说明见 `contracts/README.md`；测试门禁、SDK runner 和真机边界见 `contracts/CI.md`。

## 发布

本次统一为 2.0.1 / v2.0.1。Web SDK 升级至 2.1.0（Node >=16.14）；Darwin / Android / OHOS 原生桥本次保持 2.0.1，Electron 桥为 2.1.0（同样的 Node 下限，并支持 `contextIsolation: false` 的宿主），通信行为均不变；手动发布命令与迁移说明见 `RELEASING.md`。
