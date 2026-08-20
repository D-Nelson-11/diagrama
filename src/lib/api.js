// Backend de workapp (NestJS) en Azure: ahi viven el parser de Sheets y las credenciales.
// Este repo es publico (GitHub Pages), por eso aqui solo va la URL, nunca la clave.
// VITE_SHEETS_API_URL la sobreescribe para dev local (.env.development.local).
// El build de produccion no lee ningun .env, asi que Pages sigue pegandole a Azure.
export const SHEETS_API =
  import.meta.env.VITE_SHEETS_API_URL ||
  'https://vestadnelsonmbackend-fhgcfkepexh8f6ff.centralus-01.azurewebsites.net/api/flujo-sheets';

// La clave se pide una vez y se guarda en el navegador; se manda como header x-api-key.
export const API_KEY_STORAGE = 'flujo-api-key';

// Spreadsheet del flujo TO BE. Vive en un archivo aparte de los del AS IS, y esa
// es justamente la separacion entre las dos pantallas: /tabs devuelve el id de
// cada pestana, asi que cada pantalla filtra por el suyo.
export const TOBE_SHEET_ID = '1fxaXlSITAp4HHdpuRfrHFy47C62FQeyUuaiMq9u489A';
