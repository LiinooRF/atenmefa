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
const FIRMA = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="160"><path d="M10 120 Q120 0 230 100 T450 40" stroke="navy" stroke-width="6" fill="none"/></svg>',
).toString('base64');
let firmaDeAntes: string | null = null;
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
  /* El caso más alto que puede salir: los BASÓFILOS que en producción tiene
     la hoja, y la firma escaneada del bioanalista. Sin los dos, la prueba
     pasaba y el papel de verdad se iba a una segunda hoja (02-12). */
  await conBase((sql) => sql`
    INSERT INTO plantilla_examen (examen, orden, analito, unidad, referencia, tipo, opciones)
    VALUES ('HEMA', 13, 'BASOFILOS', '%', '', 'analito', '') ON CONFLICT DO NOTHING`);
  const [u] = await conBase((sql) => sql`SELECT firma FROM "user" WHERE email = 'laboratorio@atenmefa.local'`);
  firmaDeAntes = u.firma;
  await conBase((sql) => sql`UPDATE "user" SET firma = ${FIRMA} WHERE email = 'laboratorio@atenmefa.local'`);
});
test.afterAll(async () => {
  await limpiar();
  await conBase((sql) => sql`DELETE FROM plantilla_examen WHERE examen = 'HEMA' AND analito = 'BASOFILOS'`);
  await conBase((sql) => sql`UPDATE "user" SET firma = ${firmaDeAntes} WHERE email = 'laboratorio@atenmefa.local'`);
});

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
    ['SEGMENTADOS', '72'], ['LINFOCITOS', '21'], ['EOSINOFILOS', '3'], ['MONOCITOS', '4'], ['BASOFILOS', '0'],
  ]) await valorDe(page, examen).fill(valor);
  await frotis.fill(FROTIS);
  await page.getByRole('button', { name: 'Dar por listos' }).click();
  await expect(page).toHaveURL(FICHA);
});

test('el informe abre con la portada: logo, empresa, RIF, teléfono, paciente y fecha', async ({ page }, info) => {
  await entrar(page, 'bioanalista');
  await page.goto(`/sistema/atencion/${orden}/documento`);

  const completa = async (portada: ReturnType<Page['locator']>) => {
    await expect(portada).toBeVisible();
    await expect(portada.locator('img')).toHaveAttribute('src', /logo/);
    await expect(portada).toContainText(clinica.razonSocial);
    await expect(portada).toContainText(`RIF ${clinica.rif}`);
    await expect(portada).toContainText(clinica.contacto.whatsapp.visible);
    await expect(portada.locator('.portada__paciente dd')).toHaveText(PACIENTE);
    await expect(portada.locator('dt', { hasText: 'Fecha' })).toBeVisible();
  };

  /* Media hoja (por defecto): la portada es un corte más, la mitad de
     arriba de la primera hoja, y el primer examen va abajo. La de hoja
     entera no sale: «no me sirve una portada a tamaño completo» (02-12). */
  const corte = page.locator('.hoja--medias > .media').first();
  await expect(corte).toHaveClass(/media--portada/);
  await expect(corte).toHaveClass(/media--arriba/);
  await completa(corte);
  await expect(page.locator('.hoja--medias > .media').nth(1)).not.toHaveClass(/media--arriba/);
  await expect(page.locator('.hoja--portada')).toBeHidden();

  // Hoja completa: la portada de hoja entera, y la de media hoja no.
  await page.locator('[data-formato="completa"]').click();
  await completa(page.locator('.hoja--portada'));
  await expect(corte).toBeHidden();
  await page.locator('[data-formato="medias"]').click();

  // El frotis ocupa el ancho de su fila: en la columna del número se partía.
  const fila = page.locator('.hoja--medias tr', { hasText: 'FROTIS DE SANGRE PERIFERICA' });
  await expect(fila.locator('td.valores__texto')).toHaveText(FROTIS);

  /* Cada corte cabe en su media hoja: si el contenido pasa del alto mínimo,
     el corte empuja al siguiente a otra hoja y la mitad queda en blanco.
     Una hematología con el frotis, la firma y el sello tiene que entrar. */
  for (const m of await page.locator('.hoja--medias > .media').all()) {
    const [alto, tope] = await m.evaluate((el) => [el.offsetHeight, parseFloat(getComputedStyle(el).minHeight)]);
    expect(alto, 'el corte no cabe en su mitad').toBeLessThanOrEqual(tope + 1);
  }

  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ format: 'Letter', margin: { top: '13mm', bottom: '13mm', left: '14mm', right: '14mm' }, printBackground: true });
  // La portada arriba y la hematología abajo: UNA hoja, para cortar.
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
  await info.attach('informe-con-portada.pdf', { body: pdf, contentType: 'application/pdf' });
  // Para mostrarlo: INFORME_EJEMPLO=/ruta/ejemplo.pdf npx playwright test portada
  if (process.env.INFORME_EJEMPLO) writeFileSync(process.env.INFORME_EJEMPLO, pdf);
});
