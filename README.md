# Precios PYME Puebla

Directorio ligero de plomeros y electricistas en Puebla, pensado para que lo lean personas y agentes de IA.

## Probarlo en tu computadora

Necesitas Node 22.23.4 o posterior.

```
npm install
npm run dev
```

Si `.env` tiene `DATABASE_URL`, lo que hagas se guarda en Neon. Sin ella se usa una base local en la carpeta `datos/`.

La terminal muestra las direcciones y la clave de revisión, que se guarda en `.env`.

1. En `/alta/` el dueño registra su negocio y recibe un enlace privado para cambiar sus precios.
2. En `/admin/` revisas cada alta o cambio y lo publicas o rechazas.
3. Lo publicado aparece en las páginas, la API y el mapa del sitio.

Los negocios de `src/data/negocios.json` son ficticios. Se ocultan en cada servicio en cuanto hay uno real, y no se ofrecen a buscadores.

`npm test` construye el sitio y prueba todo el recorrido con una base de datos temporal.

## Para agentes

`/llms.txt`, `/api/servicios.json`, `/api/negocios.json` y una versión `.md` de cada página de servicio.

## Publicarlo después en Vercel

Variables que hay que definir:

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Dirección de la base en Neon, con su contraseña. Nunca va en el código. |
| `ADMIN_PASSWORD` | Clave de `/admin/`, de 16 caracteres o más. |
| `SITE_URL` | Tu dominio, cuando lo tengas. |

Antes de recibir datos de negocios reales, publica un aviso de privacidad.
