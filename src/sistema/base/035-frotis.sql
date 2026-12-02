-- EL FROTIS, DENTRO DE LA HEMATOLOGÍA COMPLETA (01-12-2026)
--
-- Pedro Tabata: «en el mismo paquete de hematología completa… pq siempre se
-- reporta también el frotis al final», «estilo selección o completar uno
-- mismo». Va después de BASÓFILOS, no se cobra aparte, y trae la lista de
-- frases que él usa; si ve algo que no está, lo escribe encima.
--
-- En producción ya se cargó a mano el 01-12; esto deja igual a la base de
-- pruebas y a cualquier instalación nueva. Se puede correr dos veces.

insert into plantilla_examen (examen, orden, analito, unidad, referencia, tipo, opciones)
values ('HEMA', 14, 'FROTIS DE SANGRE PERIFERICA', '', '', 'analito', '')
on conflict do nothing;

update plantilla_examen set opciones = array_to_string(array[
  'SIN ALTERACIONES',
  'LIGERA LEUCOCITOSIS EN SERIE BLANCA',
  'MODERADA LEUCOCITOSIS EN SERIE BLANCA',
  'MARCADA LEUCOCITOSIS EN SERIE BLANCA',
  'LIGERA LEUCOCITOSIS A PREDOMINIO DE LINFOCITOS EN SERIE BLANCA',
  'LIGERA LEUCOCITOSIS A PREDOMINIO DE NEUTROFILOS EN SERIE BLANCA',
  'LIGERA LEUCOPENIA EN SERIE BLANCA',
  'MODERADA LEUCOPENIA EN SERIE BLANCA',
  'MARCADA LEUCOPENIA EN SERIE BLANCA',
  'LIGERA NEUTROFILIA EN SERIE BLANCA',
  'MODERADA NEUTROFILIA EN SERIE BLANCA',
  'MARCADA NEUTROFILIA EN SERIE BLANCA',
  'LIGERA EOSINOFILIA EN SERIE BLANCA',
  'MODERADA EOSINOFILIA EN SERIE BLANCA',
  'MARCADA EOSINOFILIA EN SERIE BLANCA',
  'LIGERA LINFOCITOSIS EN SERIE BLANCA',
  'MODERADA LINFOCITOSIS EN SERIE BLANCA',
  'MARCADA LINFOCITOSIS EN SERIE BLANCA',
  'LIGERA HIPOCROMIA EN SERIE ROJA',
  'MODERADA HIPOCROMIA EN SERIE ROJA',
  'LIGERA HIPOCROMIA Y MICROCITOSIS EN SERIE ROJA',
  'TROMBOCITOSIS LEVE',
  'TROMBOCITOSIS MODERADA',
  'TROMBOCITOSIS MARCADA',
  'TROMBOCITOPENIA LEVE',
  'TROMBOCITOPENIA MODERADA',
  'TROMBOCITOPENIA MARCADA'
], E'\n')
where examen = 'HEMA' and orden = 14 and analito = 'FROTIS DE SANGRE PERIFERICA';
