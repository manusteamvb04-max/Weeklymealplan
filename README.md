# 🥗 MenúSemanal

![Deploy](https://github.com/manusteamvb04-max/Weeklymealplan/actions/workflows/deploy.yml/badge.svg)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

Planificador de **menús semanales** y **lista de la compra** según tus objetivos. Es una web 100 % estática (HTML, CSS y JavaScript puro), sin backend, sin cuentas y sin claves de API. Todo se guarda en tu navegador.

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
- **Recetas:** 49 recetas mediterráneas y españolas, económicas y de temporada. Puedes crear las tuyas con cálculo de macros, coste, dietas y alérgenos en vivo, añadir fotos, importar recetas con JSON-LD (schema.org/Recipe) y organizarlas en colecciones.
- **Lista de la compra:** suma y agrupa por secciones del supermercado, multiplica por personas, descuenta tu despensa, permite marcar lo comprado, añadir o quitar productos y estima el coste con precios editables.
- **Exportación:** copiar como texto, CSV (compatible con Excel en español), PDF y vista de impresión limpia. Copia de seguridad en JSON.
- **Interfaz:** móvil primero, modo claro y oscuro, en español, con etiquetas, contraste y navegación por teclado.

## Estructura

```
├── .github/workflows/deploy.yml   Despliegue en GitHub Pages
├── assets/                        Imágenes y capturas
├── data/
│   ├── recipes.json               Recetas (ingredientes + gramos por ración)
│   ├── ingredientes.json          Nutrición, sección y alérgenos de cada ingrediente
│   ├── prices.json                Precios medios en €/kg (editables)
│   └── config.json                Proxy opcional para importar por URL
├── src/
│   ├── nutricion.js               Calorías y macros
│   ├── generadorMenu.js           Algoritmo del menú semanal
│   ├── recetario.js               Recetas propias, colecciones, JSON-LD
│   ├── listaCompra.js             Agregación de ingredientes y coste
│   ├── exportar.js                Texto, CSV, PDF y copia de seguridad
│   ├── almacenamiento.js          localStorage
│   └── *UI.js, main.js, *.css     Interfaz
├── tests/                         Pruebas con node:test
├── worker/proxy.js                Cloudflare Worker opcional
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
- **Precios:** son medias aproximadas en €/kg; ajústalos a tu supermercado.

## Privacidad

No hay servidor ni analítica. Perfil, menú, lista y recetas propias se guardan en el `localStorage` de tu navegador y no salen de él. Las fotos que subas se reducen y se guardan también ahí.

## Mejora futura: asistente con IA generativa (opcional)

Para sugerir recetas nuevas con un modelo de lenguaje **sin exponer claves en el cliente**, el diseño recomendado es un proxy propio (por ejemplo un Cloudflare Worker):

1. La clave de API se guarda como *secret* del Worker, nunca en este repositorio.
2. El Worker solo acepta peticiones desde tu dominio de GitHub Pages, limita el tamaño y la frecuencia, y reenvía el prompt al proveedor.
3. La app llama al Worker y valida la respuesta (formato de receta, ingredientes conocidos) antes de guardarla.

`worker/proxy.js` es un ejemplo mínimo (importación de recetas por URL) que sirve de base.

## Créditos y licencia

Las ideas de recetas propias, colecciones, importación y lista de la compra se inspiran en [Mealie](https://github.com/mealie-recipes/mealie); **no se ha copiado código ni datos suyos** (Mealie usa AGPL-3.0). Los valores nutricionales son aproximaciones por 100 g y los precios son estimaciones.

Distribuido bajo licencia [MIT](LICENSE).
