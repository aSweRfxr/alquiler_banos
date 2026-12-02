# Baños Móviles — gestión de alquiler de baños químicos

React + TypeScript + Vite + Tailwind, instalable como PWA, publicada en GitHub Pages.
Base de datos y login: Supabase (se conecta en la Etapa 2).

## Etapa 1: publicar la página en GitHub (sin costo)

### 1. Crear el repositorio
1. Entrá a github.com e iniciá sesión.
2. Botón **New** (nuevo repositorio).
3. Nombre: `alquiler-banos`. Visibilidad: **Public** (el plan gratuito de Pages lo exige).
4. No marques "Add a README" ni nada más. Creá el repositorio vacío.

### 2. Subir los archivos
**Opción A, desde el navegador (la más simple):**
1. Descomprimí el ZIP en tu computadora.
2. En el repositorio vacío, tocá **uploading an existing file**.
3. Arrastrá **todo el contenido** de la carpeta (no la carpeta en sí). Tiene que incluir `.github`, `public` y `src`.
4. Abajo, **Commit changes**.
5. Verificá que en el repositorio exista `.github/workflows/deploy.yml`. Si no aparece (algunos sistemas ocultan las carpetas que empiezan con punto): **Add file → Create new file**, escribí el nombre `.github/workflows/deploy.yml` y pegá el contenido del archivo.

**Opción B, con Git instalado:**
```
cd alquiler-banos
git init
git add .
git commit -m "Etapa 1"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/alquiler-banos.git
git push -u origin main
```

### 3. Activar GitHub Pages
1. En el repositorio: **Settings → Pages**.
2. En **Source** elegí **GitHub Actions**.
3. Andá a la pestaña **Actions**. Se ejecuta "Publicar en GitHub Pages" (tarda 1 a 3 minutos). Si ya había terminado antes de activar Pages, entrá al workflow y tocá **Re-run all jobs**.
4. Cuando aparezca el tilde verde, tu página está en:
   `https://TU_USUARIO.github.io/alquiler-banos/`

### 4. Probar en el celular
- **Android (Chrome):** menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari):** botón Compartir → *Agregar a pantalla de inicio*.
Se abre a pantalla completa con su ícono.

## Etapa 2 (siguiente): Supabase
Tablas, seguridad (RLS), login y conexión. Las claves públicas se cargan en
**Settings → Secrets and variables → Actions → Variables** con los nombres
`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (ver `.env.example`).
**Nunca** subas la clave `service_role` ni la contraseña de la base de datos.

## Desarrollo local (opcional)
```
npm install
npm run dev
```
