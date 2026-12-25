import * as React from 'react';
import { mark, type PerfMarkName } from './perfMarks';

/**
 * 放在"结果出现"的位置：挂载时打一个标记，不渲染任何内容。
 * `version` 变化时再打一次（例如日历网格更新）。
 */
export function PerfMark({ name, version }: { name: PerfMarkName; version?: unknown }) {
  React.useEffect(() => {
    mark(name);
  }, [name, version]);
  return null;
}
