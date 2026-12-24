import { runPlanRequest, type PlanRequest, type PlannerMessage } from './plannerRunner';

/**
 * 规划 Worker：只把消息转发给 plannerRunner，逻辑都在可测试的执行器里。
 * 不访问 IndexedDB，不读系统时间；新请求到来时主线程会 terminate 旧 Worker 再新建。
 */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<PlanRequest>) => void) | null;
  postMessage: (message: PlannerMessage) => void;
};

scope.onmessage = (event) => {
  void runPlanRequest(event.data, { emit: (message) => scope.postMessage(message) });
};
