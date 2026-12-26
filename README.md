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

## Cotización de agente a agente

Un negocio cotiza solo si activa "Cotizaciones automáticas" en su alta. El presupuesto se calcula con sus precios, su costo de visita y su recargo por urgencia. No interviene un modelo de lenguaje, así que no puede inventar precios.

1. El agente del cliente pide la cotización y recibe un folio y un rango preliminar.
2. El dueño la ve en su enlace privado, en "Ver cotizaciones", y confirma el precio final o la rechaza.
3. El agente consulta el folio y ve la respuesta.

Con el sitio encendido, `npm run demo` hace de agente del cliente. Desde Claude Code también puedes conectarlo:

```
claude mcp add --transport http precios http://localhost:4321/mcp
```

ChatGPT y las apps de Claude necesitan el sitio publicado en internet.

Límites: 60 cotizaciones por negocio al día, vigencia de 7 días y borrado a los 90. El dueño no recibe avisos: se entera cuando el cliente le escribe o cuando abre su enlace.

## Para agentes

- `/llms.txt`, `/api/servicios.json`, `/api/negocios.json` y una versión `.md` de cada página de servicio.
- `/mcp`: servidor MCP. `/api/cotizaciones` y `/openapi.json`: lo mismo por HTTP.

## Medir si aparece en ChatGPT y Claude

`docs/preguntas.csv` tiene 20 preguntas y la página que debería responder cada una. Con el sitio publicado, hazlas cada semana en una conversación nueva, con la búsqueda web activada, y anota si citan el sitio.

## Publicarlo después en Vercel

Variables que hay que definir:

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Dirección de la base en Neon, con su contraseña. Nunca va en el código. |
| `ADMIN_PASSWORD` | Clave de `/admin/`, de 16 caracteres o más. |
| `SITE_URL` | Tu dominio, cuando lo tengas. |
| `RESPONSABLE_NOMBRE`, `RESPONSABLE_CORREO`, `RESPONSABLE_DOMICILIO` | Datos del aviso de privacidad. En Vercel, el alta queda cerrada hasta tener los tres. |
| `GOOGLE_VERIFICACION`, `BING_VERIFICACION` | Códigos para registrar el sitio en Google Search Console y Bing Webmaster Tools. Opcionales. |

El aviso de privacidad está en `/privacidad/`. Haz que lo revise un abogado antes de recibir negocios reales.
