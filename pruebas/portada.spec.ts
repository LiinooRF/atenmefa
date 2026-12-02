/**
 * La portada del informe de laboratorio y el frotis (01-12).
 *
 * «Sí o sí» una portada: logo, la empresa con su RIF y su teléfono, el
 * paciente y la fecha. Y el frotis de Pedro dentro de la hematología, al
 * final, elegido de la lista o escrito a mano.
 *
 * La prueba deja el PDF tal como sale de «Guardar en PDF» adjunto al
 * reporte (informe-con-portada.pdf), para mirarlo.
 */
import { writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { entrar, cedulaDePrueba, borrarPacientes, borrarServicios, casillaDelExamen, conBase, FICHA } from './apoyo';
import { clinica } from '../src/data/clinica';

test.describe.configure({ mode: 'serial' });

const CEDULA = cedulaDePrueba(41, 0);
const HEMA = 'ZP Hematología Completa';
const PACIENTE = 'María Fernanda Rojas Ejemplo';
const FROTIS = 'LIGERA LEUCOCITOSIS A PREDOMINIO DE NEUTROFILOS EN SERIE BLANCA';
let orden = '';

const limpiar = async () => {
  await borrarPacientes(CEDULA);
  await borrarServicios(HEMA);
};
test.beforeAll(async () => {
  await limpiar();
  await conBase((sql) => sql`
    INSERT INTO servicio (nombre, categoria, precio, moneda, activo, plantilla)
    VALUES (${HEMA}, 'laboratorio', 4, 'USD', true, 'HEMA')`);
});
test.afterAll(limpiar);

const valorDe = (page: Page, examen: string) =>
  page.locator('#res-cuerpo tr')
    .filter({ has: page.locator(`input[name="examen"][value="${examen}"]`) })
    .first().locator('[name="valor"]');

test('el frotis va al final de la hematología, con la lista de Pedro', async ({ page }) => {
  await entrar(page, 'recepcionista');
  await page.goto(`/sistema/atencion/nueva?cedula=${encodeURIComponent(CEDULA)}&tipo=laboratorio`);
  await page.locator('#c-nombre').fill(PACIENTE);
  await page.locator('#c-edad').fill('34');
  await page.locator('#c-sexo').selectOption('Femenino');
  await page.locator('[data-ir="1"]').click();
  await casillaDelExamen(page, HEMA).check();
  await page.getByRole('button', { name: 'Guardar la orden' }).click();
  await expect(page).toHaveURL(FICHA);
  orden = page.url().split('/atencion/')[1].split(/[/?#]/)[0];

  await page.context().clearCookies();
  await entrar(page, 'bioanalista');
  await page.goto(`/sistema/atencion/${orden}/resultados`);

  // El último renglón de la hoja es el frotis, y trae sus frases para elegir.
  const examenes = page.locator('#res-cuerpo input[name="examen"]');
  await expect(examenes.last()).toHaveValue('FROTIS DE SANGRE PERIFERICA');
  const frotis = valorDe(page, 'FROTIS DE SANGRE PERIFERICA');
  const lista = await frotis.getAttribute('list');
  expect(lista).toBeTruthy();
  await expect(page.locator(`datalist#${lista} option`)).toHaveCount(27);
  await expect(page.locator(`datalist#${lista} option`).first()).toHaveAttribute('value', 'SIN ALTERACIONES');

  for (const [examen, valor] of [
    ['HEMOGLOBINA', '13,8'], ['HEMATOCRITO', '41'], ['VCM', '88'], ['HCM', '29'],
    ['CHCM', '33'], ['ERITROCITOS', '4,7'], ['PLAQUETAS', '265.000'], ['LEUCOCITOS', '12.400'],
    ['SEGMENTADOS', '72'], ['LINFOCITOS', '21'], ['EOSINOFILOS', '3'], ['MONOCITOS', '4'],
  ]) await valorDe(page, examen).fill(valor);
  await frotis.fill(FROTIS);
  await page.getByRole('button', { name: 'Dar por listos' }).click();
  await expect(page).toHaveURL(FICHA);
});

test('el informe abre con la portada: logo, empresa, RIF, teléfono, paciente y fecha', async ({ page }, info) => {
  await entrar(page, 'bioanalista');
  await page.goto(`/sistema/atencion/${orden}/documento`);

  const portada = page.locator('.hoja--portada');
  await expect(portada).toBeVisible();
  await expect(portada.locator('img')).toHaveAttribute('src', /logo/);
  await expect(portada).toContainText(clinica.razonSocial);
  await expect(portada).toContainText(`RIF ${clinica.rif}`);
  await expect(portada).toContainText(clinica.contacto.whatsapp.visible);
  await expect(portada.locator('.portada__paciente dd')).toHaveText(PACIENTE);
  await expect(portada.locator('dt', { hasText: 'Fecha' })).toBeVisible();
  // Es la primera hoja, en los dos formatos.
  await expect(page.locator('.lienzo > .hoja').first()).toHaveClass(/hoja--portada/);

  // El frotis ocupa el ancho de su fila: en la columna del número se partía.
  const fila = page.locator('.hoja--medias tr', { hasText: 'FROTIS DE SANGRE PERIFERICA' });
  await expect(fila.locator('td.valores__texto')).toHaveText(FROTIS);

  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ format: 'Letter', margin: { top: '13mm', bottom: '13mm', left: '14mm', right: '14mm' }, printBackground: true });
  await info.attach('informe-con-portada.pdf', { body: pdf, contentType: 'application/pdf' });
  // Para mostrarlo: INFORME_EJEMPLO=/ruta/ejemplo.pdf npx playwright test portada
  if (process.env.INFORME_EJEMPLO) writeFileSync(process.env.INFORME_EJEMPLO, pdf);
});
