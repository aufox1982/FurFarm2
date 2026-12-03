import { APP_VERSION } from '@plem/shared';
import { config } from './config';
import { createApp } from './app';
import { createAppRepo, createFarmRepo } from './repo';

const farm = createFarmRepo();
const app = createAppRepo();
createApp(farm, app).listen(config.port, () => {
  console.log(`Племенная программа, сервер v${APP_VERSION}. API: http://localhost:${config.port}/api  (farm_data: ${farm.kind}, служебная БД: ${app.kind}, год: ${config.currentYear})`);
  if (farm.kind === 'demo') console.log('Демо-режим: пользователи admin / ivanova / kim, пароль demo123');
});
