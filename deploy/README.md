# Paquete Docker de despliegue

Este directorio permite construir imágenes reproducibles del frontend Expo Web y
del backend FastAPI con el pipeline de IA. El empaquetado Docker **no equivale a
un despliegue público**: prueba que el sistema se puede entregar y ejecutar en
un host que cumpla los requisitos.

## Componentes

| Imagen | Contenido |
|---|---|
| `hilo-frontend:<tag>` | Build estático Expo Web y Nginx como proxy `/api` |
| `hilo-backend:<tag>` | FastAPI, ffmpeg, dependencias y pipeline de IA CUDA |

La imagen backend no incluye pesos de modelos ni audios de usuario. Los pesos se
descargan en la primera ejecución y se conservan en los volúmenes de caché.

## Requisitos del host

- Docker y Docker Compose.
- Para inferencia real: GPU NVIDIA, driver compatible y NVIDIA Container Toolkit.
- 8 GB de VRAM como mínimo validado; 16 GB recomendados.
- Al menos 35 GB libres para imagen, dependencias y cachés.
- Aceptación explícita de la licencia CPML de XTTS-v2.

## Construir las imágenes

Desde la raíz del repositorio:

```bash
chmod +x deploy/build-images.sh
IMAGE_TAG=deployment-candidate ./deploy/build-images.sh
```

El script construye y etiqueta:

```text
hilo-frontend:deployment-candidate
hilo-backend:deployment-candidate
```

Comprobar que se crearon:

```bash
docker image inspect hilo-frontend:deployment-candidate hilo-backend:deployment-candidate
```

## Ejecutar en un host con GPU

1. Comprueba que Docker ve la GPU:

   ```bash
   docker run --rm --gpus all nvidia/cuda:12.8.0-base-ubuntu22.04 nvidia-smi
   ```

2. Crea la configuración privada:

   ```bash
   cd deploy
   cp backend/.env.example backend/.env
   ```

3. Solo si se acepta la licencia CPML, establece `COQUI_TOS_AGREED=1` en
   `backend/.env`. Configura también el dominio final en `CORS_ORIGINS`.

4. Levanta los servicios usando las imágenes empaquetadas:

   ```bash
   IMAGE_TAG=deployment-candidate docker compose up
   ```

5. Valida `/health`, `/api/v1/status` y una traducción real antes de publicar un
   dominio.

## Qué queda fuera de este paquete

- Provisión de una GPU o de un proveedor cloud.
- Instalación de NVIDIA Container Toolkit en el host.
- Dominio, HTTPS, autenticación y rate limiting.
- Validación de inferencia GPU dentro de Docker en el host de destino.

Por lo tanto, la afirmación correcta para una entrega académica es:

> La aplicación está containerizada en imágenes Docker reproducibles y dispone
> de un `docker-compose.yml` para un host con GPU NVIDIA. El despliegue público
> no se realizó porque no se contó con infraestructura GPU, NVIDIA Container
> Toolkit, dominio/HTTPS ni un tier gratuito compatible con la inferencia del
> pipeline completo.

No afirmar que existe una URL pública ni que la inferencia GPU en contenedor fue
validada si no se ejecutó la prueba del apartado anterior.
