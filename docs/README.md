# 🚀 Pricing Platform

Plataforma de análisis comparativo de precios — monorepo profesional listo para producción.

## Stack Tecnológico

- **Backend**: Node.js + Express + TypeScript
- **Frontend**: React + Next.js + TypeScript + Tailwind CSS + Recharts
- **Base de datos**: PostgreSQL 15 + TimescaleDB
- **Orquestación**: Docker Compose
- **Scraping**: n8n (workflows)
- **Proxy**: Nginx

## Estructura del Proyecto

```
pricing-platform/
├── backend/          # API Node.js + Express + TypeScript
├── frontend/         # Next.js + React + Tailwind
├── database/         # Schema + Seed SQL
├── nginx/            # Configuración proxy inverso
└── docs/             # Documentación
```

## Requisitos Previos

- Docker Engine 24+
- Docker Compose v2+
- 4GB RAM mínimo recomendado
- Puertos libres: 80, 3000, 3001, 5432, 5678

## Instalación Rápida

```bash
# 1. Clonar/entrar al directorio
cd ~/pricing-platform

# 2. Copiar variables de entorno
cp .env.example .env

# 3. Editar .env con tus valores seguros
nano .env

# 4. Levantar todos los servicios
docker-compose up -d --build

# 5. Verificar que todo esté OK
docker-compose ps
```

## URLs de Acceso

| Servicio    | URL                           |
|-------------|-------------------------------|
| Frontend    | http://localhost:3001         |
| Backend API | http://localhost:3000         |
| API Health  | http://localhost:3000/api/health |
| n8n         | http://localhost:5678         |
| Nginx       | http://localhost:80           |

## Variables de Entorno (.env)

```env
POSTGRES_PASSWORD=tu_password_seguro
JWT_SECRET=tu_jwt_secret_minimo_32_chars
N8N_WEBHOOK_SECRET=tu_n8n_secret
```

## Endpoints API

### SKUs
| Método | Endpoint                    | Descripción                        |
|--------|-----------------------------|------------------------------------|
| GET    | /api/skus                   | Listado paginado de SKUs           |
| GET    | /api/skus/:sku              | Detalle de un SKU                  |
| GET    | /api/skus/:sku/comparison   | Comparativa con competidores       |
| POST   | /api/skus/batch-update      | Actualización masiva de precios    |

### Competitors
| Método | Endpoint                    | Descripción                        |
|--------|-----------------------------|------------------------------------|
| GET    | /api/competitors            | Listar competidores                |
| POST   | /api/competitors            | Crear competidor                   |

### Analysis
| Método | Endpoint                            | Descripción                       |
|--------|-------------------------------------|-----------------------------------|
| GET    | /api/analysis/dashboard             | KPIs del dashboard                |
| GET    | /api/analysis/risk-skus             | Top 100 SKUs en riesgo            |
| GET    | /api/analysis/market-position/:sku  | Posición en mercado               |
| GET    | /api/analysis/trends/:sku           | Tendencias de precios             |

### Alerts
| Método | Endpoint                    | Descripción                        |
|--------|-----------------------------|------------------------------------|
| GET    | /api/alerts                 | Listar alertas                     |
| PUT    | /api/alerts/:id/resolve     | Resolver alerta                    |
| DELETE | /api/alerts/:id             | Eliminar alerta                    |

### Webhooks (n8n)
| Método | Endpoint                    | Descripción                        |
|--------|-----------------------------|------------------------------------|
| POST   | /api/webhook/n8n-scrape     | Recibir datos de scraping          |
| POST   | /api/webhook/n8n-analysis   | Trigger de análisis                |

## Configuración n8n

1. Acceder a http://localhost:5678
2. Crear workflow de scraping
3. Configurar nodo HTTP Request hacia cada competidor
4. Agregar rate limiting (1-2 seg entre requests)
5. Enviar resultados via POST a `http://backend:3000/api/webhook/n8n-scrape`
6. Header requerido: `x-n8n-secret: {N8N_WEBHOOK_SECRET}`

### Payload esperado por webhook:
```json
{
  "updates": [
    {
      "sku": "SKU-001",
      "competitorId": 1,
      "price": 67990,
      "inStock": true,
      "url": "https://competidor.cl/producto"
    }
  ]
}
```

## Sistema de Alertas

| Tipo          | Descripción                                           | Severidad     |
|---------------|-------------------------------------------------------|---------------|
| UNDERCUT      | Competidor >15% más barato                            | HIGH/MEDIUM   |
| OUTOFSTOCK    | Competidor sin stock (oportunidad)                    | POSITIVE      |
| SPIKE         | Subida repentina de precio de competidor              | MEDIUM        |
| TREND_DOWN    | Tendencia bajista en competidor                       | MEDIUM        |
| MARKET_LEADER | Tenemos el precio más bajo del mercado                | POSITIVE      |

## Comandos Útiles

```bash
# Ver logs de todos los servicios
docker-compose logs -f

# Ver logs solo del backend
docker-compose logs -f backend

# Reiniciar un servicio específico
docker-compose restart backend

# Acceder a la base de datos
docker-compose exec postgres psql -U pricing_user -d pricing_db

# Ver estadísticas de la BD
docker-compose exec postgres psql -U pricing_user -d pricing_db -c "SELECT * FROM v_risk_skus LIMIT 10;"

# Parar todos los servicios
docker-compose down

# Parar y eliminar volúmenes (CUIDADO: borra datos)
docker-compose down -v
```

## Deploy en Hostinger VPS

```bash
# Instalar Docker en Ubuntu/Debian
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Instalar Docker Compose
sudo apt install docker-compose-plugin

# Transferir proyecto al VPS
scp -r ~/pricing-platform usuario@tu-vps:/home/usuario/

# En el VPS
cd ~/pricing-platform
cp .env.example .env
nano .env  # Editar con valores de producción
docker-compose up -d --build
```

## Arquitectura de Base de Datos

- **competitors**: Registro de competidores monitoreados
- **own_skus**: Catálogo de SKUs propios
- **competitor_prices**: Snapshot actual de precios por competidor
- **price_history**: Serie temporal (TimescaleDB) de historial
- **price_alerts**: Centro de alertas generadas
- **price_analytics**: Estadísticas agregadas por SKU

## Escalabilidad

La plataforma está optimizada para 12,000 SKUs con 7 competidores:
- Índices optimizados en sku, competitor_id, timestamp
- TimescaleDB para consultas de series temporales eficientes
- Compresión automática de historial >30 días
- Retención de 2 años de historial
- Connection pooling (20 conexiones max)

---

Desarrollado con ❤️ para análisis de precios en tiempo real.
