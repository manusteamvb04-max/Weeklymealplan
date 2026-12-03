# 🥗 MenúSemanal

![Deploy](https://github.com/manusteamvb04-max/Weeklymealplan/actions/workflows/deploy.yml/badge.svg)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

Planificador de **menús semanales** y **lista de la compra** según tus objetivos. Es una web 100 % estática (HTML, CSS y JavaScript puro) que se guarda todo en tu navegador, sin cuentas ni claves de API en el código. Opcionalmente, un Cloudflare Worker propio permite importar recetas desde cualquier URL con ayuda de IA.

> ⚠️ **Aviso:** MenúSemanal es una herramienta orientativa. **No sustituye el consejo de un dietista-nutricionista** ni de un profesional sanitario. Consulta con uno si tienes alguna patología, alergia grave, embarazo o un trastorno de la conducta alimentaria.

## Capturas

| Perfil y objetivos | Menú semanal |
|---|---|
| ![Perfil](assets/capturas/perfil.png) | ![Menú](assets/capturas/menu.png) |

| Lista de la compra | Recetas |
|---|---|
| ![Lista](assets/capturas/compra.png) | ![Recetas](assets/capturas/recetas.png) |

*(Añade tus capturas en `assets/capturas/` con esos nombres.)*

## Funciones

- **Perfil y objetivos:** calorías con la fórmula Mifflin-St Jeor, factor de actividad y objetivo (perder grasa, mantener o ganar músculo), con reparto de macros. Dietas (omnívora, vegetariana, vegana, sin gluten, sin lactosa), alérgenos, alimentos que no te gustan, 3 a 5 comidas, personas, presupuesto y ayuno intermitente (14:10, 16:8, 18:6).
- **Menú semanal:** 7 días con desayuno, comida, cena y snacks, dentro del ±10 % de tus calorías. Evita repetir recetas, reutiliza sobras (batch cooking) y permite regenerar todo, cambiar una comida, bloquearla o intercambiarla arrastrando.
- **Recetas:** 57 recetas (49 propias mediterráneas y españolas más 8 adaptadas de recetas de dominio público). Puedes crear las tuyas con cálculo de macros, coste, dietas y alérgenos en vivo, añadir fotos y organizarlas en colecciones. Se importan con JSON-LD (schema.org/Recipe), con **Cooklang** (`.cook`) o, con el Worker opcional, **desde cualquier URL con IA**.
- **Lista de la compra:** suma y agrupa por secciones del supermercado, multiplica por personas, descuenta tu despensa, permite marcar lo comprado, añadir o quitar productos y estima el coste con precios editables.
- **Exportación:** copiar como texto, CSV (compatible con Excel en español), PDF y vista de impresión limpia. Copia de seguridad en JSON.
- **Interfaz:** móvil primero, modo claro y oscuro, en español, con etiquetas, contraste y navegación por teclado.

## Estructura

```
├── .github/workflows/deploy.yml   Despliegue en GitHub Pages
├── assets/                        Imágenes y capturas
├── data/
│   ├── recipes.json               Recetas propias (ingredientes + gramos por ración)
│   ├── recipes-extra.json         Recetas adaptadas de dominio público (con fuente y licencia)
│   ├── ingredientes.json          Nutrición, sección y alérgenos de cada ingrediente
│   ├── ingredientes-extra.json    Ingredientes adicionales
│   ├── prices.json / prices-extra.json   Precios medios en €/kg (editables)
│   └── config.json                Dirección del Worker (proxyUrl) para importar por URL
├── src/
│   ├── nutricion.js               Calorías y macros
│   ├── generadorMenu.js           Algoritmo del menú semanal
│   ├── recetario.js               Recetas propias, colecciones, JSON-LD
│   ├── cooklang.js                Importador de recetas Cooklang
│   ├── importarIA.js              Convierte la respuesta de la IA en una receta
│   ├── listaCompra.js             Agregación de ingredientes y coste
│   ├── exportar.js                Texto, CSV, PDF y copia de seguridad
│   ├── almacenamiento.js          localStorage
│   └── *UI.js, main.js, *.css     Interfaz
├── tests/                         Pruebas con node:test
├── worker/
│   ├── ia.js                      Cloudflare Worker: proxy de páginas + lectura de recetas con Workers AI
│   └── wrangler.toml              Configuración del Worker (binding de IA)
└── index.html
```

## Instalación y pruebas

Necesitas [Node.js](https://nodejs.org) 20 o superior solo para las pruebas y para servir la web en local. La app no tiene dependencias.

```bash
git clone https://github.com/manusteamvb04-max/Weeklymealplan.git
cd Weeklymealplan
npm test       # pruebas unitarias
npm start      # servidor local (no abras index.html con file://, los módulos ES lo impiden)
```

## Despliegue en GitHub Pages

1. Sube el proyecto a la rama `main`.
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Cada `push` a `main` ejecuta `.github/workflows/deploy.yml`: pasa las pruebas, copia `index.html`, `src/`, `data/` y `assets/` y publica el sitio. Si una prueba falla, no se publica.
4. La web quedará en `https://<usuario>.github.io/<repositorio>/`; la dirección exacta aparece en el resumen del workflow y en Settings → Pages.

## Personalizar los datos

- **Recetas:** añade objetos a `data/recipes.json` con `id`, `nombre`, `tipo` (`desayuno`, `comida`, `cena` o `snack`), `minutos`, `etiquetas`, `ingredientes` (`id` + gramos por ración) y `pasos`. Calorías, macros, dietas, alérgenos y coste se calculan solos.
- **Ingredientes nuevos:** añádelos a `data/ingredientes.json` (valores por 100 g) y su precio a `data/prices.json`.
- **Importar Cooklang:** en la pestaña Recetas, «Pegar o subir recetas (.cook)». Los ingredientes se emparejan con la base y se convierten a gramos por ración; los que no se reconocen quedan marcados para completarlos con «Editar».
- **Precios:** son medias aproximadas en €/kg; ajústalos a tu supermercado.

## Importar recetas con IA (opcional)

La barra «Importar con IA desde una URL» de la pestaña Recetas usa un Cloudflare Worker propio. La clave no existe en el código: la IA se usa mediante un *binding* de Cloudflare Workers AI, que tiene un cupo diario gratuito.

1. En [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Create Worker** (plantilla Hello World, **sin conectar a Git**). Después **Edit code**, pega el contenido de `worker/ia.js` y **Deploy**.
2. En el Worker: **Settings → Bindings → Add → Workers AI**, con el nombre de variable `AI`.
3. Pon la dirección del Worker en `data/config.json`, sin barra final:
   ```json
   { "proxyUrl": "https://TU-WORKER.TU-SUBDOMINIO.workers.dev" }
   ```
4. Opcional: las variables `ORIGEN_PERMITIDO` (tu dominio de GitHub Pages) y `MODELO` (modelo de Workers AI) se pueden definir en el Worker; por defecto el código usa los de este repositorio.

Cómo funciona: el Worker descarga la página (solo desde tu dominio de GitHub Pages o `localhost`, y rechaza direcciones internas), lee su JSON-LD o su texto y pide a la IA ingredientes, pasos y una estimación nutricional. La web empareja los ingredientes con su base y calcula los macros; si no reconoce alguno, usa la estimación de la IA y marca la receta con `estimado-ia`. Los resultados son aproximados y conviene revisarlos con «Editar». Las recetas importadas se guardan solo en tu navegador y conservan la licencia de su origen.

## Privacidad

No hay servidor propio ni analítica. Perfil, menú, lista y recetas propias se guardan en el `localStorage` de tu navegador y no salen de él. Las fotos que subas se reducen y se guardan también ahí. Si usas la importación con IA, la dirección de la página y su texto pasan por tu Worker y por Cloudflare Workers AI.

## Fuentes de recetas y licencias

| Fuente | Uso en este proyecto | Licencia |
|---|---|---|
| [ronaldl29/public-domain-recipes](https://github.com/ronaldl29/public-domain-recipes) | 8 recetas adaptadas en `data/recipes-extra.json` (gramos por ración, pasos reescritos y valores nutricionales calculados por MenúSemanal). Cada receta conserva autor, enlace al original y nota de adaptación. | Dominio público (Unlicense) |
| [Mealie](https://github.com/mealie-recipes/mealie) | Solo inspiración de funciones (recetas propias, colecciones, importación). **No se ha copiado código ni datos** | AGPL-3.0 |
| [Cooklang](https://cooklang.org) | El importador `src/cooklang.js` está escrito desde cero a partir de la sintaxis pública del formato | — |

Recetas autoras de las adaptadas: nacchofer31 (lentejas), octopusonfire (tortilla), ivn1s (pulpo a la gallega), daviduhden (paella), enrique95 (zarangollo), jakub-korsak (shakshuka), siggines (sopa de chorizo y garbanzos) e isaac-hill (pollo al limón).

Los repositorios [githubrecipes/recipes](https://github.com/githubrecipes/recipes) y [wedesoft/anymeal](https://github.com/wedesoft/anymeal) son GPL-3.0 y no se han usado. Las recetas que importes con Cooklang, JSON-LD o IA conservan la licencia de su origen: comprueba que puedes usarlas.

Los valores nutricionales son aproximaciones por 100 g y los precios son estimaciones.

## Licencia

Distribuido bajo licencia [MIT](LICENSE).
