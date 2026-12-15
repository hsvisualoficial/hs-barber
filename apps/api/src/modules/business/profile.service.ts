import { BusinessType, Prisma } from '@prisma/client';
import { prisma } from '../../config';
import { ConflictError, NotFoundError } from '../../common/errors';
import { LinkConfig, linkConfig } from '../booking/config';

export const SEGMENTOS = ['BARBEARIA', 'SALAO', 'MANICURE', 'ESTETICA', 'SPA', 'OUTRO'] as const;
type Segmento = (typeof SEGMENTOS)[number];

const TIPO: Record<Segmento, BusinessType> = {
  BARBEARIA: 'BARBERSHOP',
  SALAO: 'SALON',
  MANICURE: 'SALON',
  ESTETICA: 'AESTHETICS',
  SPA: 'SPA',
  OUTRO: 'OTHER',
};
const SEGMENTO: Record<BusinessType, Segmento> = {
  BARBERSHOP: 'BARBEARIA',
  SALON: 'SALAO',
  AESTHETICS: 'ESTETICA',
  SPA: 'SPA',
  OTHER: 'OUTRO',
};

/** Campos que não têm coluna própria e ficam em `settings`. */
const EXTRAS = ['responsavel', 'telefoneFixo', 'instagram', 'documento', 'razaoSocial', 'rua', 'numero', 'complemento', 'bairro'] as const;

export type ProfileInput = Partial<Record<(typeof EXTRAS)[number], string>> & {
  nome?: string;
  whatsapp?: string;
  segmento?: Segmento;
  cep?: string;
  cidade?: string;
  uf?: string;
  logo?: string | null;
  link?: LinkConfig;
};

class ProfileService {
  async get(businessId: string, userId: string) {
    const [business, me, hours] = await Promise.all([
      prisma.business.findUnique({ where: { id: businessId }, include: { logo: { select: { data: true } } } }),
      prisma.user.findFirst({ where: { id: userId, businessId }, select: { name: true, email: true } }),
      prisma.workingHours.findFirst({ where: { businessId, professionalId: null }, select: { id: true } }),
    ]);
    if (!business) throw new NotFoundError('Estabelecimento');
    const settings = (business.settings ?? {}) as Record<string, unknown>;
    const texto = (k: string) => (typeof settings[k] === 'string' ? (settings[k] as string) : '');
    const segmento = SEGMENTOS.find((s) => s === settings.segmento);

    return {
      ...(Object.fromEntries(EXTRAS.map((k) => [k, texto(k)])) as Record<(typeof EXTRAS)[number], string>),
      nome: business.name,
      whatsapp: business.phone,
      // Só vale o segmento guardado se ainda combina com o tipo do cadastro.
      segmento: segmento && TIPO[segmento] === business.type ? segmento : SEGMENTO[business.type],
      responsavel: 'responsavel' in settings ? texto('responsavel') : (me?.name ?? ''),
      // Endereço antigo, gravado numa linha só, aparece no campo da rua.
      rua: 'rua' in settings ? texto('rua') : (business.address ?? ''),
      cep: business.zipCode ?? '',
      cidade: business.city ?? '',
      uf: business.state ?? '',
      logo: business.logo?.data ?? null,
      email: me?.email ?? '',
      temHorarios: !!hours,
      slug: business.slug,
      link: linkConfig(business.settings),
    };
  }

  async update(businessId: string, userId: string, data: ProfileInput) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: { settings: true, address: true },
    });
    if (!business) throw new NotFoundError('Estabelecimento');

    const settings = { ...((business.settings ?? {}) as Record<string, unknown>) };
    for (const k of EXTRAS) if (data[k] !== undefined) settings[k] = data[k];
    if (data.segmento) settings.segmento = data.segmento;
    if (data.link) settings.link = data.link;

    const campos: Prisma.BusinessUpdateInput = { settings: settings as Prisma.InputJsonValue };
    if (data.nome !== undefined) campos.name = data.nome;
    if (data.whatsapp !== undefined) campos.phone = data.whatsapp;
    if (data.segmento) campos.type = TIPO[data.segmento];
    if (data.cep !== undefined) campos.zipCode = data.cep || null;
    if (data.cidade !== undefined) campos.city = data.cidade || null;
    if (data.uf !== undefined) campos.state = data.uf || null;
    if ([data.rua, data.numero, data.complemento, data.bairro].some((v) => v !== undefined)) {
      const t = (k: string) => (typeof settings[k] === 'string' ? (settings[k] as string) : '');
      const rua = 'rua' in settings ? t('rua') : (business.address ?? '');
      campos.address = [[rua, t('numero')].filter(Boolean).join(', '), t('complemento'), t('bairro')].filter(Boolean).join(' - ') || null;
    }

    try {
      await prisma.business.update({ where: { id: businessId }, data: campos });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictError('Este WhatsApp já está cadastrado em outro estabelecimento.');
      }
      throw error;
    }

    if (data.logo === null) {
      await prisma.businessLogo.deleteMany({ where: { businessId } });
    } else if (data.logo) {
      await prisma.businessLogo.upsert({
        where: { businessId },
        create: { businessId, data: data.logo },
        update: { data: data.logo },
      });
    }
    return this.get(businessId, userId);
  }
}

export const profileService = new ProfileService();
