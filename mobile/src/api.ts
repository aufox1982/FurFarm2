/** HTTP-клиент к общему серверу. Адрес сервера и токен хранятся в защищённом хранилище устройства. */
import * as SecureStore from 'expo-secure-store';

let baseUrl = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.0.10:4000';
let token: string | null = null;
let onUnauthorized: () => void = () => {};

export const getBaseUrl = () => baseUrl;
export async function loadStored() {
  baseUrl = (await SecureStore.getItemAsync('plem.api')) || baseUrl;
  token = await SecureStore.getItemAsync('plem.token');
  return { baseUrl, token };
}
export async function setBaseUrl(url: string) { baseUrl = url.replace(/\/+$/, ''); await SecureStore.setItemAsync('plem.api', baseUrl); }
export async function setToken(t: string | null, remember = true) {
  token = t;
  if (t && remember) await SecureStore.setItemAsync('plem.token', t); else await SecureStore.deleteItemAsync('plem.token');
}
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(`Нет связи с сервером ${baseUrl}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) { await setToken(null); onUnauthorized(); }
    throw new Error((data as { error?: string }).error || `Ошибка ${res.status}`);
  }
  return data as T;
}
export const get = <T,>(p: string) => api<T>('GET', p);
export const post = <T,>(p: string, b?: unknown) => api<T>('POST', p, b ?? {});
export const put = <T,>(p: string, b?: unknown) => api<T>('PUT', p, b ?? {});
export const patch = <T,>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {});
