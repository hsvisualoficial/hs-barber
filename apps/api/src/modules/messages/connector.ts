/**
 * Conexão com o WhatsApp. Hoje é a Evolution API (conexão por QR Code). Quando houver a
 * conexão oficial, ela entra aqui com as mesmas quatro funções.
 */
import axios, { AxiosError } from 'axios';
import { env } from '../../config';

export type ConnectionState = 'connected' | 'disconnected' | 'unavailable';

export class SendError extends Error {}

const api = () =>
  axios.create({
    baseURL: env.EVOLUTION_API_URL,
    headers: { apikey: env.EVOLUTION_API_KEY },
    timeout: 20000,
  });

const statusOf = (e: unknown) => (e as AxiosError).response?.status;

export const connector = {
  async state(instance: string): Promise<{ state: ConnectionState; number?: string }> {
    try {
      const { data } = await api().get(`/instance/connectionState/${instance}`);
      if ((data?.instance?.state ?? data?.state) !== 'open') return { state: 'disconnected' };
    } catch (e) {
      return { state: statusOf(e) === 404 ? 'disconnected' : 'unavailable' };
    }
    try {
      const { data } = await api().get('/instance/fetchInstances', { params: { instanceName: instance } });
      const found = (Array.isArray(data) ? data : []).find((i) => i?.name === instance);
      const number = String(found?.ownerJid ?? '').split('@')[0].replace(/\D/g, '');
      return { state: 'connected', number: number || undefined };
    } catch {
      return { state: 'connected' };
    }
  },

  /** Cria a conexão, se ainda não existir, e devolve o QR Code como imagem. */
  async qrcode(instance: string): Promise<string> {
    const { data: list } = await api().get('/instance/fetchInstances');
    if (!(Array.isArray(list) ? list : []).some((i) => i?.name === instance)) {
      await api().post('/instance/create', { instanceName: instance, qrcode: true, integration: 'WHATSAPP-BAILEYS' });
    }
    const { data } = await api().get(`/instance/connect/${instance}`);
    const image = data?.base64 ?? data?.qrcode?.base64;
    if (!image) throw new Error('QR Code indisponível');
    return String(image).startsWith('data:') ? image : `data:image/png;base64,${image}`;
  },

  async logout(instance: string): Promise<void> {
    await api().delete(`/instance/logout/${instance}`);
  },

  async send(instance: string, phone: string, text: string): Promise<void> {
    const digits = phone.replace(/\D/g, '');
    // Com DDI, um número brasileiro tem 12 ou 13 dígitos; sem DDI, 10 ou 11.
    const number = digits.length <= 11 ? `55${digits}` : digits;
    try {
      await api().post(`/message/sendText/${instance}`, { number, text });
    } catch (e) {
      const body = JSON.stringify((e as AxiosError).response?.data ?? '');
      if (body.includes('"exists":false')) throw new SendError('Número sem WhatsApp');
      throw new SendError('O WhatsApp não aceitou o envio');
    }
  },
};
