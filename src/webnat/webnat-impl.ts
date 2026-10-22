/**
 * WebnatImpl - Webnat 门面实现类
 *
 * 统一整合原始消息、广播消息与方法调用等多种 Webnat 能力的门面（Facade）类。
 */

import { BroadcastWebnat } from './broadcast-webnat';
import { WebnatError } from './error';
import { Message, Param } from './message';
import { MethodWebnat } from './method-webnat';
import { RawWebnat } from './raw-webnat';
import { Webnat } from './webnat';
import { getUuid, getWindow, getWindowAsAny } from '../util';

/**
 * 把消息序列化为 JSON 字符串
 *
 * 序列化失败（BigInt、循环引用等）统一抛出 SERIALIZATION_FAILED，
 * 使 method() 以明确的错误码立即失败，handler 的结果无法序列化时也回复同一个错误码。
 */
const stringify = (message: Record<string, Param>): string => {
  try {
    return JSON.stringify(message);
  } catch (error) {
    throw WebnatError.serializationFailed(error);
  }
};

export class WebnatImpl implements Webnat {
  /**
   * 连接唯一标识符
   * 用于区分不同的连接实例（mainframe或各个 iframe）
   */
  readonly id = getUuid();

  /** 原始消息传递器实例 */
  private rawWebnat: RawWebnat = new RawWebnat(this.id, (message: Message) => {
    this.sendMessage(message);
  });

  /** 广播消息传递器实例 */
  private broadcastWebnat: BroadcastWebnat = new BroadcastWebnat(
    this.id,
    (message: Message) => {
      this.sendMessage(message);
    }
  );

  /** 方法调用消息传递器实例 */
  private methodWebnat: MethodWebnat = new MethodWebnat(this.id, (message: Message) => {
    this.sendMessage(message);
  });

  /**
   * iframe 消息转发映射表
   *
   * key: iframe 的连接 ID
   * value: 向该 iframe 发送消息的函数（通过 postMessage）
   *
   * 仅 mainframe 维护，用于将 Native 消息转发到目标 iframe。
   * 当 iframe 发送 OPEN 消息时注册，发送 CLOSE 消息时移除。
   */
  private transmits: Map<string, (message: Message) => void> = new Map();

  constructor() {
    this.load();
  }

  // ==================== 原始消息 API ====================

  /**
   * 注册原始消息接收回调函数
   *
   * 用于接收来自对端的原始消息
   *
   * @param listener 消息接收回调函数
   * 注意：同一个回调函数重复注册只会生效一次
   */
  onRaw(listener: (param: Param | undefined) => void): void {
    return this.rawWebnat.on(listener);
  }

  /**
   * 移除原始消息接收回调函数
   *
   * @param listener 要移除的回调函数（必须与注册时的函数引用完全相同）
   */
  offRaw(listener: (param: Param | undefined) => void): void {
    return this.rawWebnat.off(listener);
  }

  /**
   * 发送原始消息
   *
   * @param param 消息体，可以是任意可序列化的数据（Param 类型）
   * @param options 选项
   */
  raw(param: Param | undefined): void {
    this.rawWebnat.raw(param);
  }

  // ==================== 广播消息 API ====================

  /**
   * 订阅广播消息
   *
   * 注册指定事件名称的回调函数
   *
   * @param name 事件名称
   * @param listener 事件回调函数
   * 注意：同一个事件可注册多个监听器
   */
  onBroadcast(name: string, listener: (param: Param | undefined) => void): void {
    return this.broadcastWebnat.on(name, listener);
  }

  /**
   * 取消订阅广播消息
   *
   * 移除指定事件名称的回调函数
   *
   * @param name 事件名称
   * @param listener 要移除的回调函数（必须与注册时的函数引用完全相同）
   */
  offBroadcast(name: string, listener: (param: Param | undefined) => void): void {
    return this.broadcastWebnat.off(name, listener);
  }

  /**
   * 异步流式监听指定事件名称的广播消息
   *
   * 用法示例：
   *   for await (const param of webnat.listenBroadcast("event")) { ... }
   *
   * @param name 事件名称
   * @returns AsyncIterable<Param | undefined> 可异步遍历的事件参数序列
   */
  listenBroadcast(name: string): AsyncIterable<Param | undefined> {
    return this.broadcastWebnat.listen(name);
  }

  /**
   * 广播消息
   *
   * 向 Native 发送广播消息
   *
   * @param name 事件名称
   * @param param 事件参数
   */
  broadcast(name: string, param: Param | undefined): void {
    this.broadcastWebnat.broadcast(name, param);
  }

  // ==================== 方法调用 API ====================

  /**
   * 注册方法处理函数
   *
   * 用于响应 Native 端发起的方法调用请求
   *
   * @param method 方法名称
   * @param listener 处理回调函数
   * @param listener.param 对端调用时传递的参数
   * @param listener.signal AbortSignal，当操作被取消时会触发 abort 事件
   * @param listener.notify 通知函数，用于在执行过程中主动向调用方发送通知
   * 注意：同一方法名只允许注册一个处理函数，后注册会覆盖先注册
   */
  onMethod(
    method: string,
    listener: (
      param: Param | undefined,
      signal: AbortSignal,
      notify: (param: Param | undefined) => void
    ) => Promise<Param | void>
  ) {
    return this.methodWebnat.on(method, listener);
  }

  /**
   * 移除方法处理函数
   *
   * @param method 方法名称
   * @param listener 要移除的处理函数（必须与注册时的函数引用完全相同）
   */
  offMethod(
    method: string,
    listener: (
      param: Param | undefined,
      signal: AbortSignal,
      notify: (param: Param | undefined) => void
    ) => Promise<Param | void>
  ) {
    return this.methodWebnat.off(method, listener);
  }

  /**
   * 调用远端方法
   *
   * @param func 方法描述对象
   * @param func.method 方法名称
   * @param func.param 方法参数
   * @param options 调用选项
   * @param options.timeout 超时时间（毫秒），超时后自动取消并抛出 'Operation Timeout' 错误
   * @param options.onNotification 收到通知消息时的回调函数
   * @param options.signal 可选，AbortSignal，用于主动取消操作；若传入时已是 aborted 状态，Promise 会立即拒绝（cancelled）
   * @returns Promise，resolve 时返回结果，reject 时返回错误
   */
  async method(
    func: {
      method: string;
      param?: Param;
    },
    options?: {
      timeout?: number;
      onNotification?: (param: Param | undefined) => void;
      signal?: AbortSignal;
    }
  ): Promise<Param | undefined> {
    return this.methodWebnat.method(func, options);
  }

  // ==================== 消息接收 ====================

  /**
   * 接收来自 Native 的消息
   *
   * 仅供 mainframe 调用，用于接收 Native 发送的消息块（可能包含多条消息）。
   * 协议对象经过 Message.from 递归验证和空值规范化后，分发到目标连接。
   *
   * @throws {Error} 如果非 mainframe 调用此方法，会抛出错误
   */
  receive = (input: unknown) => {
    const message = Message.from(input);
    if (!message) return;
    try {
      if (!this.isMainframe()) {
        throw new Error(`Only mainframe can receive messages from Native`);
      }
      // 验证消息魔数
      if (message.magic !== Message.MAGIC) {
        if (process.env.NODE_ENV === 'development') {
          console.error(`Invalid message magic, expected '${Message.MAGIC}', got '${message.magic}'`);
        }
        return;
      }
      if (message.to === this.id) {
        this.rawWebnat.receive(message);
        this.broadcastWebnat.receive(message);
        this.methodWebnat.receive(message);
      }else {
        const transmit = this.transmits.get(message.to);
        if (transmit) {
          transmit(message);
        }
      }
    } catch (error) {
      if (process.env.NODE_ENV === 'development') {
        console.error(error);
      }
    }
  };

  // ==================== 生命周期方法 ====================

  /**
   * 加载连接
   *
   * 初始化事件监听并建立与 Native 的连接：
   * 1. 注册 pagehide 事件监听器（页面卸载/进入 bfcache 时清理；现代浏览器对 unload 已逐步弃用）
   * 2. 注册 message 事件监听器（处理来自 iframe/mainframe 的消息）
   * 3. 发送 OPEN 消息通知 Native 端连接已建立
   */
  private load = () => {
    // 优先使用 `pagehide`：在现代浏览器（含 bfcache 场景）下比 `unload` 更可靠；
    // `unload` 已被 Chrome / Safari 列入弃用路线，可能不会触发。
    getWindow().addEventListener('pagehide', this.unload);
    getWindow().addEventListener('message', this.onEvent);

    // 通知 Native 端连接已建立
    const message = Message.open(this.id, { origin: getWindow().location.origin, isMainframe: this.isMainframe() });
    this.sendMessage(message);
  };

  /**
   * 卸载连接
   *
   * 页面卸载时调用（`pagehide`），清理资源并通知 Native 端连接关闭：
   * 1. 移除事件监听器
   * 2. 如果是 mainframe，代理通知 Native 所有 iframe 连接已关闭
   * 3. 通知 Native 当前连接已关闭（立即发送）
   * 4. 清理各个消息处理器的资源
   */
  private unload = () => {
    // 移除事件回调函数
    getWindow().removeEventListener('pagehide', this.unload);
    getWindow().removeEventListener('message', this.onEvent);

    this.transmits.forEach((_, id) => {
      const message = Message.close(id);
      this.sendMessage(message);
    });
    // 清空 transmits，避免残留可能已死的 source 引用
    this.transmits.clear();
    // 通知 Native 当前连接已关闭（立即发送，不等待定时器）
    const message = Message.close(this.id);
    this.sendMessage(message);
    // 清理各个消息处理器的资源
    this.methodWebnat.unload();
    this.broadcastWebnat.unload();
    this.rawWebnat.unload();
  };

  /**
   * 替已失联的 iframe 走 close 流程
   *
   * 当 mainframe 向某个 iframe `postMessage` 失败（iframe 已被 JS 删除、
   * 跨域销毁、或 `event.source` 为 null）时，由 mainframe 主动替它通知 Native，
   * 防止 transmits 残留 dead source 引用以及 Native 侧连接残留。
   *
   * 该方法是幂等的：若 `iframeId` 已不在 transmits 中则不重复发送 close。
   *
   * @param iframeId 失联 iframe 的连接 ID
   */
  private handleIframeGone = (iframeId: string) => {
    if (!this.transmits.has(iframeId)) {
      return;
    }
    this.transmits.delete(iframeId);
    if (process.env.NODE_ENV === 'development') {
      console.warn(`[Webnat] iframe ${iframeId} unreachable; sending close on its behalf.`);
    }
    const closeMessage = Message.close(iframeId);
    this.sendMessage(closeMessage);
  };

  // ==================== 私有辅助方法 ====================

  /**
   * 判断当前窗口是否为 mainframe
   *
   * 首次调用时判断环境并缓存结果，后续调用直接返回缓存值
   *
   * @returns true 表示 mainframe，false 表示 iframe
   */
  private isMainframe = (): boolean => {
    // 首次调用时判断环境并重写自身
    const result = getWindow().self === getWindow().top;
    this.isMainframe = () => result;
    return result;
  };

  /**
   * 消息事件处理函数
   *
   * 处理 Web 端收到的 postMessage 事件，支持两种消息格式：
   * 协议对象通过 postMessage 发送，并在分发 / 转发前递归校验业务字段。
   *
   * 根据当前环境（mainframe 或 iframe）进行不同处理：
   *
   * **mainframe 处理来自 iframe 的消息**：
   * - OPEN 动作：注册 iframe 的消息转发函数到 transmits 映射表
   * - CLOSE 动作：从 transmits 映射表移除 iframe 的消息转发函数
   * - 其他动作：原样转发给 Native（通过 sender）
   *
   * **iframe 处理来自 mainframe 的消息**：
   * - 验证消息目标是否为当前连接（message.to === this.id）
   * - 如果是，分发给 rawWebnat、broadcastWebnat、methodWebnat
   * - 如果不是，忽略（可能是其他 iframe 的消息）
   *
   * @param event MessageEvent 事件对象，包含消息数据
   */
  private onEvent = (event: any) => {
    try {
      const message = Message.from(event.data);
      if (!message) return;

      if (this.isMainframe()) {
        // mainframe 处理来自 iframe 的消息
        const { from, to } = message;
        if (to === Message.NATIVE_UUID) {
          if (message.open) {
            // 注册 iframe 的消息转发函数
            const source = event.source as Window | null;
            this.transmits.set(from, (msg: Message) => {
              if (!source) {
                // 源已失联：替 iframe 走 close 流程
                this.handleIframeGone(from);
                return;
              }
              try {
                source.postMessage(msg.toDictionary(), '*');
              } catch (error) {
                // iframe 已销毁/跨域不可达：替它走 close 流程
                if (process.env.NODE_ENV === 'development') {
                  console.warn('[Webnat] postMessage to iframe failed:', error);
                }
                this.handleIframeGone(from);
              }
            });
          } else if (message.close) {
            // 移除 iframe 的消息转发函数
            this.transmits.delete(from);
          }
          this.sendMessage(message);
        }
      } else {
        // iframe 处理来自 mainframe 的消息
        // 验证消息目标是否为当前连接
        if (message.to === this.id) {
          // 当前连接是目标，分发给各个消息处理器
          try {
            this.rawWebnat.receive(message);
          } catch (error) {
            if (process.env.NODE_ENV === 'development') {
              console.error(error);
            }
          }
          try {
            this.broadcastWebnat.receive(message);
          } catch (error) {
            if (process.env.NODE_ENV === 'development') {
              console.error(error);
            }
          }
          try {
            this.methodWebnat.receive(message);
          } catch (error) {
            if (process.env.NODE_ENV === 'development') {
              console.error(error);
            }
          }
        }
      }
    } catch (error) {
      if (process.env.NODE_ENV === 'development') {
        console.error(error);
      }
    }
  };

  /**
   * 发送消息
   *
   * 根据当前环境选择发送方式：
   * - mainframe：通过 sender 发送给 Native（支持批量发送和立即发送）
   * - iframe：通过 postMessage 发送给 mainframe，由 mainframe 转发给 Native
   *
   * @param message 消息对象
   */
  private sendMessage = (message: Message) => {
    // 在源 frame 校验，不能等父 frame 序列化失败后让调用端一直等超时。
    const dictionary = message.toDictionary();
    if (this.isMainframe()) {
      // mainframe 直接发送给 Native
      this.sendMessageToNative(dictionary);
    } else {
      // iframe 通过 postMessage 发送给 mainframe 转发
      try {
        getWindow().top?.postMessage(dictionary, '*');
      } catch (error: any) {
        throw error?.name === 'DataCloneError' ? WebnatError.serializationFailed(error) : error;
      }
    }
  };

  /**
   * 发送消息给 Native
   *
   * 首次调用时根据平台检测并缓存 handler，后续直接调用（性能优化）。
   * 使用自重写模式（self-rewriting）避免每次调用都进行平台检测。
   *
   * 支持平台：
   * - iOS/macOS: window.webkit.messageHandlers.__native_webnat__.postMessage
   *   - 传递校验后的普通协议字典，不传递 Message 类实例
   * - Android/HarmonyOS: window.__native_webnat__.postMessage
   *   - 需要传递 JSON 字符串，Native 端需要手动解析
   *
   * @param message 消息对象（iOS 传递协议字典，Android / OHOS / Electron 传递 JSON 字符串）
   * @throws {Error} 不支持的平台时抛出错误
   */
  private sendMessageToNative = (message: Record<string, Param>) => {
    const win = getWindowAsAny();
    let handler: ((message: Record<string, Param>) => void) | null = null;
    if (win.webkit?.messageHandlers?.__native_webnat__?.postMessage) {
      // iOS/macOS 平台：直接传递对象
      const iosHandler = win.webkit.messageHandlers.__native_webnat__;
      handler = (message: Record<string, Param>) => {
        try {
          iosHandler.postMessage(message);
        } catch (error: any) {
          // 结构化克隆失败（函数、Symbol 等）与 JSON 序列化失败是同一语义
          throw error?.name === 'DataCloneError' ? WebnatError.serializationFailed(error) : error;
        }
      };
    } else if (win.__native_webnat__?.postMessage) {
      // Android/HarmonyOS 平台：需要传递 JSON 字符串
      const androidHandler = win.__native_webnat__;
      handler = (message: Record<string, Param>) => androidHandler.postMessage(stringify(message));
    }
    if (handler) {
      // 检测到可用平台后，重写自身为直接调用（避免后续的平台检测）
      this.sendMessageToNative = (message: Record<string, Param>) =>
        handler!(message);
    } else {
      // 未检测到可用平台，重写自身为抛出错误
      this.sendMessageToNative = (_: Record<string, Param>) => {
        throw new Error(`Unsupported platform: unable to find Native handler`);
      };
    }
    this.sendMessageToNative(message);
  };
}
