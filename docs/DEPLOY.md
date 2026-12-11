# Guia de Deploy: HS-Barber no Hostinger EasyPanel

Este guia detalha a preparação do sistema HS-Barber para deploy no ambiente Hostinger EasyPanel.

## 1. Pré-requisitos
- Conta Hostinger com EasyPanel habilitado.
- Domínio apontado para o IP do seu servidor EasyPanel.
- Repositório GitHub privado criado para o código fonte.

## 2. Configuração do Projeto no EasyPanel
1. Crie um novo projeto chamado `HS-Barber`.
2. Adicione os seguintes serviços de banco de dados:
   - **PostgreSQL 15**:
     - Configurar senha forte e salvar em local seguro.
     - Montar volume persistente em `/var/lib/postgresql/data`.
   - **Redis 7**:
     - Configuração padrão.

## 3. Configuração dos Apps (Backend & Frontend)

### Backend (Express API)
- **Fonte**: GitHub (branch `main`).
- **Build Context**: Raiz do repositório.
- **Dockerfile**: `docker/api/Dockerfile`.
- **Porta**: 3001.
- **Variáveis de Ambiente**:
  - `NODE_ENV=production`
  - `DATABASE_URL` (conexão com PostgreSQL do EasyPanel)
  - `REDIS_URL` (conexão com Redis do EasyPanel)
  - `JWT_SECRET` (mínimo 32 caracteres)
  - `JWT_REFRESH_SECRET` (mínimo 32 caracteres)
  - `PORT=3001`

### Frontend (Next.js)
- **Fonte**: GitHub (branch `main`).
- **Build Context**: Raiz do repositório.
- **Dockerfile**: `docker/web/Dockerfile`.
- **Porta**: 3000.
- **Build Args**:
  - `NEXT_PUBLIC_API_URL`: URL do seu backend.
  - `NEXT_PUBLIC_WS_URL`: URL do seu servidor WebSocket.

## 4. Inicialização do Banco de Dados
Após o primeiro deploy do backend, execute o comando de migração:
```bash
npx prisma migrate deploy
```

## 5. Integração GitHub
- Conecte o repositório GitHub ao projeto no EasyPanel.
- O EasyPanel detectará automaticamente os Dockerfiles e iniciará os builds conforme o push na branch `main`.
