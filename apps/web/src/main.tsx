import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { createStorageServices, openDatabase } from '@resiva/persistence';
import { App, type StorageHandlers } from './app/App';
import { APP_VERSION } from './lib/appVersion';
import { deviceLocalToday } from './lib/today';
import './index.css';

/** 打开 IndexedDB 数据库 resiva，组装存储接口；"今天"用设备当地日期（NFR13.1）。 */
async function openStorage(handlers: StorageHandlers) {
  // "现在"只在界面层读取系统时间，存储层通过参数接收。
  const now = () => new Date().toISOString();
  const db = await openDatabase({ now, onVersionChange: handlers.onVersionChange });
  return createStorageServices({ db, today: deviceLocalToday, now, appVersion: APP_VERSION });
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('ROOT_ELEMENT_MISSING');
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App openStorage={openStorage} today={deviceLocalToday} />
    </BrowserRouter>
  </StrictMode>,
);
