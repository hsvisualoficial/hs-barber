import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { documentoValido, limparDocumento } from '../../common/documento';
import { ownerOnly } from '../../common/owner';
import { profileService, SEGMENTOS } from './profile.service';

const texto = (max: number) => z.string().trim().max(max);
const digitos = (v: string) => v.replace(/\D/g, '');

const schema = z.object({
  nome: texto(100).min(2, 'Informe o nome do estabelecimento'),
  responsavel: texto(100),
  whatsapp: z
    .string()
    .transform((v) => {
      const d = digitos(v);
      return d.length <= 11 ? `55${d}` : d;
    })
    .refine((d) => d.length === 12 || d.length === 13, 'Confira o WhatsApp: DDD e número'),
  telefoneFixo: z.string().transform(digitos).refine((d) => !d || d.length === 10 || d.length === 11, 'Confira o telefone, com DDD'),
  instagram: texto(40).transform((v) => v.replace(/^@+/, '')),
  documento: z.string().transform(limparDocumento).refine((v) => !v || documentoValido(v), 'CPF ou CNPJ inválido'),
  razaoSocial: texto(160),
  segmento: z.enum(SEGMENTOS),
  cep: z.string().transform(digitos).refine((d) => !d || d.length === 8, 'CEP com 8 números'),
  rua: texto(160),
  numero: texto(12),
  complemento: texto(60),
  bairro: texto(80),
  cidade: texto(80),
  uf: z.string().trim().toUpperCase().refine((v) => !v || /^[A-Z]{2}$/.test(v), 'Estado com 2 letras'),
  // Já reduzida no navegador. null remove.
  logo: z.string().max(150_000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/).nullable(),
  link: z.object({
    ativo: z.boolean(),
    antecedencia: z.union([z.literal(1), z.literal(2), z.literal(24)]),
    dias: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  }),
}).partial();

type Handler = (req: Request) => Promise<unknown>;
const run = (handler: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: await handler(req) });
  } catch (error) {
    next(error);
  }
};

const router: Router = Router();

router.get('/', run((req) => {
  ownerOnly(req);
  return profileService.get(req.user!.businessId, req.user!.userId);
}));
router.put('/', run((req) => {
  ownerOnly(req);
  return profileService.update(req.user!.businessId, req.user!.userId, schema.parse(req.body));
}));

export { router as profileRoutes };
