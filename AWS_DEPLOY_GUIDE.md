# Guía de Despliegue en AWS EC2 (Docker Compose v2)

## 1. Preparar el servidor Ubuntu (EC2)

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose-v2 git
sudo systemctl enable --now docker
sudo usermod -aG docker ubuntu
```
*(Cierra sesión SSH y vuelve a entrar para aplicar el grupo `docker`.)*

## 2. Clonar el repositorio

```bash
git clone https://github.com/Frankmollo/TallerDeGrado_Final.git
cd TallerDeGrado_Final
```

## 3. Configurar variables de entorno (`.env` en la raíz)

Crea `.env` usando como referencia `backend/.env.example`:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=GENERA_UNA_CONTRASENA_FUERTE
POSTGRES_DB=marketplace_db

JWT_SECRET_KEY=GENERA_UNA_CLAVE_ALEATORIA_MINIMO_32_CARACTERES
APP_ENV=production
ENABLE_PAYMENT_SIMULATION=false
FRONTEND_URL=https://tu-dominio.com

GROQ_API_KEY=gsk_...
GROQ_MODEL=llama-3.3-70b-versatile

STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_CLAIMS_EMAIL=mailto:admin@uagrm.edu.bo
```

## 4. Construir y levantar los contenedores

```bash
docker compose up --build -d
```

## 5. Aplicar migraciones Alembic (obligatorio)

```bash
docker exec -it nexusapp_backend alembic upgrade head
```

*(Solo en entornos de prueba/demo, puedes cargar datos iniciales con `docker exec -it nexusapp_backend python seed.py`.)*

## 6. Verificar estado y seguridad de red

```bash
curl http://localhost/api/apps/categorias
curl http://localhost/health
```

* En el **Security Group** de AWS EC2 abre únicamente `80` (HTTP) y `443` (HTTPS). **No expongas el puerto `5432`** a internet.
* Configura TLS/HTTPS con Nginx + Certbot (o AWS ALB + ACM) para habilitar Web Push PWA y Webhooks de Stripe en producción.
