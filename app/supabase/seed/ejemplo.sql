-- DATOS DE EJEMPLO · inventados · generados por scripts/seed-example.mjs

begin;

insert into public.cohorts (id, name, region_id, year, mentor_name, is_example) overriding system value values
(9001, 'Cohort Norte 2026', 'mex', 2026, 'Pr. Mauricio Lenz', true),
(9002, 'Cohort Antillas 2026', 'car', 2026, 'Pr. Rafael Ibarra', true),
(9003, 'Cohort Istmo 2026', 'cam', 2026, 'Pr. Mauricio Lenz', true),
(9004, 'Cohort Caribe Sur 2026', 'atl', 2026, 'Pr. Mauricio Lenz', true),
(9005, 'Cohort Andes 2026', 'and', 2026, 'Pr. Mauricio Lenz', true),
(9006, 'Cohort Río de la Plata 2026', 'cs', 2026, 'Pr. Mauricio Lenz', true);

insert into public.churches (id, name, kind, region_id, country, city, address_text, address_lat, address_lng, member_since, launch_date, is_example) overriding system value values
(5001,'Comunidad Gracia y Verdad Puebla','established','mex','México','Puebla','Calle de ejemplo 1171, La Floresta, Puebla',19.0418,-98.2265,2015,null,true),
(5002,'Iglesia Evangelio Vivo Mérida','established','mex','México','Mérida','Calle de ejemplo 1334, Las Flores, Mérida',20.9350,-89.6434,2016,null,true),
(5003,'Comunidad Emanuel Guadalajara','established','mex','México','Guadalajara','Calle de ejemplo 231, El Prado, Guadalajara',null,null,2016,null,true),
(5004,'Iglesia Gracia Monterrey','established','mex','México','Monterrey','Calle de ejemplo 709, El Prado, Monterrey',25.6482,-100.2829,2012,null,true),
(5005,'Iglesia Sola Fe Ciudad de México','established','mex','México','Ciudad de México','Calle de ejemplo 2126, Los Pinos, Ciudad de México',19.4531,-99.1662,2014,null,true),
(5006,'Iglesia Semilla Mérida','established','mex','México','Mérida','Calle de ejemplo 2080, San Miguel, Mérida',20.9320,-89.5913,2017,null,true),
(5007,'Comunidad Gracia y Verdad Monterrey','established','mex','México','Monterrey',null,null,null,2014,null,true),
(5008,'Iglesia Semilla Ciudad de México','established','mex','México','Ciudad de México','Calle de ejemplo 1748, Centro, Ciudad de México',null,null,2016,null,true),
(5009,'Iglesia Cristo Rey Mérida','established','mex','México','Mérida',null,null,null,2021,null,true),
(5010,'Comunidad Redención Puerto España','established','car','Trinidad y Tobago','Puerto España','Calle de ejemplo 1567, El Prado, Puerto España',10.6614,-61.5279,2012,null,true),
(5011,'Iglesia Sola Fe Kingston','established','car','Jamaica','Kingston','Calle de ejemplo 485, Los Pinos, Kingston',18.0208,-76.7534,2013,null,true),
(5012,'Comunidad Emanuel San Juan','established','car','Puerto Rico','San Juan',null,null,null,2020,null,true),
(5013,'Iglesia El Camino Santiago','established','car','República Dominicana','Santiago',null,null,null,2020,null,true),
(5014,'Iglesia Pan de Vida Santiago','established','car','República Dominicana','Santiago','Calle de ejemplo 2152, Los Pinos, Santiago',19.4262,-70.7166,2017,null,true),
(5015,'Iglesia Sola Fe San Pedro Sula','established','cam','Honduras','San Pedro Sula','Calle de ejemplo 163, San Miguel, San Pedro Sula',15.4736,-88.0189,2018,null,true),
(5016,'Iglesia La Roca San José','established','cam','Costa Rica','San José','Calle de ejemplo 732, La Floresta, San José',9.9349,-84.1078,2014,null,true),
(5017,'Iglesia Pan de Vida Belmopán','established','cam','Belice','Belmopán','Calle de ejemplo 1623, Barrio Norte, Belmopán',17.2654,-88.7569,2014,null,true),
(5018,'Iglesia Evangelio Vivo Managua','established','cam','Nicaragua','Managua','Calle de ejemplo 347, Barrio Norte, Managua',null,null,2017,null,true),
(5019,'Iglesia Nueva Esperanza Tegucigalpa','established','cam','Honduras','Tegucigalpa','Calle de ejemplo 1138, Barrio Sur, Tegucigalpa',14.0830,-87.1815,2022,null,true),
(5020,'Comunidad Emanuel San Pedro Sula','established','cam','Honduras','San Pedro Sula','Calle de ejemplo 923, Los Pinos, San Pedro Sula',15.5079,-88.0163,2018,null,true),
(5021,'Iglesia Ciudad de Dios San Pedro Sula','established','cam','Honduras','San Pedro Sula',null,null,null,2019,null,true),
(5022,'Iglesia Semilla Ibagué','established','atl','Colombia','Ibagué','Calle de ejemplo 458, Las Flores, Ibagué',4.4332,-75.2435,2014,null,true),
(5023,'Iglesia La Roca Medellín','established','atl','Colombia','Medellín','Calle de ejemplo 584, Las Flores, Medellín',null,null,2020,null,true),
(5024,'Iglesia Cristo Rey Georgetown','established','atl','Guyana','Georgetown','Calle de ejemplo 1569, El Prado, Georgetown',6.8300,-58.1695,2012,null,true),
(5025,'Iglesia Puerta Abierta Maracaibo','established','atl','Venezuela','Maracaibo','Calle de ejemplo 1888, Centro, Maracaibo',10.6406,-71.6530,2014,null,true),
(5026,'Iglesia La Roca Caracas','established','atl','Venezuela','Caracas',null,null,null,2015,null,true),
(5027,'Comunidad Gracia y Verdad Georgetown','established','atl','Guyana','Georgetown','Calle de ejemplo 123, Los Pinos, Georgetown',6.8211,-58.1247,2015,null,true),
(5028,'Iglesia La Roca Georgetown','established','atl','Guyana','Georgetown','Calle de ejemplo 1659, Los Pinos, Georgetown',null,null,2019,null,true),
(5029,'Iglesia El Camino Paramaribo','established','atl','Surinam','Paramaribo','Calle de ejemplo 209, Barrio Norte, Paramaribo',5.8428,-55.2390,2017,null,true),
(5030,'Iglesia Ciudad de Dios Lima','established','and','Perú','Lima',null,null,null,2013,null,true),
(5031,'Iglesia La Roca La Paz','established','and','Bolivia','La Paz','Calle de ejemplo 1583, San Miguel, La Paz',-16.5378,-68.1614,2010,null,true),
(5032,'Iglesia Sola Fe Guayaquil','established','and','Ecuador','Guayaquil','Calle de ejemplo 446, San Miguel, Guayaquil',-2.1775,-79.9099,2022,null,true),
(5033,'Iglesia Pan de Vida Arequipa','established','and','Perú','Arequipa','Calle de ejemplo 1809, Barrio Norte, Arequipa',null,null,2016,null,true),
(5034,'Iglesia Semilla Quito','established','and','Ecuador','Quito','Calle de ejemplo 1775, Centro, Quito',-0.1610,-78.4917,2012,null,true),
(5035,'Iglesia Puerta Abierta Buenos Aires','established','cs','Argentina','Buenos Aires','Calle de ejemplo 256, La Floresta, Buenos Aires',-34.5965,-58.3815,2022,null,true),
(5036,'Comunidad Redención Asunción','established','cs','Paraguay','Asunción','Calle de ejemplo 1252, Los Pinos, Asunción',-25.2554,-57.5879,2022,null,true),
(5037,'Iglesia Sola Fe Concepción','established','cs','Chile','Concepción','Calle de ejemplo 2083, La Floresta, Concepción',-36.8254,-73.0631,2013,null,true),
(5038,'Iglesia Puerta Abierta Buenos Aires','established','cs','Argentina','Buenos Aires','Calle de ejemplo 2344, San Miguel, Buenos Aires',null,null,2021,null,true),
(5039,'Comunidad Redención Montevideo','established','cs','Uruguay','Montevideo',null,null,null,2013,null,true),
(5040,'Iglesia Ciudad de Dios Montevideo','established','cs','Uruguay','Montevideo',null,null,null,2009,null,true),
(5041,'Iglesia Sola Fe Concepción','established','cs','Chile','Concepción',null,null,null,2011,null,true),
(5042,'Iglesia Gracia Concepción','established','cs','Chile','Concepción','Calle de ejemplo 961, Barrio Norte, Concepción',-36.8524,-73.0365,2021,null,true),
(5043,'Comunidad Gracia y Verdad Guadalajara','plantation','mex','México','Guadalajara',null,null,null,2025,'2025-11-12',true),
(5044,'Iglesia Cristo Rey Mérida','plantation','mex','México','Mérida','Calle de ejemplo 2378, Centro, Mérida',20.9535,-89.6445,2026,'2026-02-23',true),
(5045,'Iglesia Sola Fe Santo Domingo','plantation','car','República Dominicana','Santo Domingo','Calle de ejemplo 1054, Las Flores, Santo Domingo',18.5262,-69.9494,2025,'2025-04-04',true),
(5046,'Iglesia Puerta Abierta Belmopán','plantation','cam','Belice','Belmopán','Calle de ejemplo 635, El Prado, Belmopán',null,null,2025,'2025-12-29',true),
(5047,'Iglesia Ciudad de Dios Belmopán','plantation','cam','Belice','Belmopán','Calle de ejemplo 2202, San Miguel, Belmopán',17.2521,-88.8045,2025,'2025-08-12',true),
(5048,'Comunidad Emanuel Heredia','plantation','cam','Costa Rica','Heredia','Calle de ejemplo 1435, Centro, Heredia',10.0004,-84.1068,2026,'2026-01-08',true),
(5049,'Iglesia Evangelio Vivo San Salvador','plantation','cam','El Salvador','San Salvador','Calle de ejemplo 1008, El Prado, San Salvador',13.7257,-89.1734,2025,'2025-09-14',true),
(5050,'Iglesia Evangelio Vivo Tegucigalpa','plantation','cam','Honduras','Tegucigalpa','Calle de ejemplo 557, El Prado, Tegucigalpa',null,null,2026,'2026-02-09',true),
(5051,'Comunidad Redención Caracas','plantation','atl','Venezuela','Caracas',null,null,null,2025,'2025-02-17',true),
(5052,'Iglesia Semilla Paramaribo','plantation','atl','Surinam','Paramaribo','Calle de ejemplo 792, Barrio Norte, Paramaribo',5.8268,-55.2123,2025,'2025-01-23',true),
(5053,'Comunidad Gracia y Verdad Cali','plantation','atl','Colombia','Cali',null,null,null,2026,'2026-05-03',true),
(5054,'Iglesia Ciudad de Dios Trujillo','plantation','and','Perú','Trujillo','Calle de ejemplo 186, Los Pinos, Trujillo',null,null,2026,'2026-01-18',true),
(5055,'Iglesia Sola Fe Santa Cruz','plantation','and','Bolivia','Santa Cruz','Calle de ejemplo 411, Los Pinos, Santa Cruz',-17.7596,-63.1807,2025,'2025-02-14',true);

insert into public.people (id, first_name, last_name, region_id, country, city, church_id, church_name, stage, assessment_step, stage_since, next_action, action_owner, due_date, last_contact_on, origin, programs, mentor_name, sending_church, birth_date, spouse_name, children, is_example) overriding system value values
(1001,'Hernán','Ramírez Sandoval','mex','México','Monterrey',null,'Iglesia Puerta Abierta Monterrey','ent',null,'2026-07-27','Revisar avance de la Residencia','mentor','2026-12-25','2026-11-06','Conferencia A29',array['Entrenamiento en su iglesia local','Escuela de plantadores']::text[],'Pr. Diego Saravia','Iglesia Bautista Central (ejemplo)','1983-08-08','Julieta','[{"name":"Juan","age":2}]'::jsonb,true),
(1002,'Esteban','Navarro Sandoval','mex','México','Monterrey',null,'Comunidad Emanuel Monterrey','rec',null,'2026-07-29','Enviar información de la red','coordinator','2026-11-13','2026-10-27','Sitio web','{}'::text[],'Pr. Mauricio Lenz','Iglesia Esperanza Viva (ejemplo)','1986-11-09','Raquel','[]'::jsonb,true),
(1003,'Esteban','Quiroga Ríos','mex','México','Guadalajara',null,'Comunidad Gracia y Verdad Guadalajara','ass',2,'2026-08-14','Terminar formulario «Plantación»','planter','2026-12-10','2026-11-09','Redes sociales','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1994-06-07','Mariela','[{"name":"Simón","age":16},{"name":"Mateo","age":15},{"name":"Ana Paula","age":12},{"name":"Mateo","age":3}]'::jsonb,true),
(1004,'Ignacio','Sandoval Ortega','mex','México','Monterrey',null,'Comunidad Redención Monterrey','ent',null,'2026-10-05','Revisar avance de la Residencia','mentor','2026-12-26','2026-11-03','Sitio web',array['Pasantía','Entrenamiento en su iglesia local']::text[],'Pr. Tomás Grün','Iglesia Esperanza Viva (ejemplo)','1995-09-22','Elena','[{"name":"Emma","age":17},{"name":"Ana Paula","age":16},{"name":"Simón","age":10}]'::jsonb,true),
(1005,'Felipe','Navarro Molina','mex','México','Mérida',null,'Iglesia La Roca Mérida','c1',null,'2026-10-30','Confirmar fecha del primer servicio','planter','2026-12-26','2026-10-28','Recomendación de un pastor','{}'::text[],'Pr. Rafael Ibarra','Iglesia Bautista Central (ejemplo)','1987-05-22','Florencia','[{"name":"Tobías","age":14},{"name":"Emma","age":5}]'::jsonb,true),
(1006,'Marcos','Ríos Fuentes','mex','México','Guadalajara',5043,'Comunidad Gracia y Verdad Guadalajara','c2',null,'2026-08-31','Conversar sobre ancianos provisionales','coordinator','2026-12-09','2026-10-23','Iglesia A29 que envía','{}'::text[],'Pr. Óscar Villalba','Iglesia Bautista Central (ejemplo)','1987-03-02','Lucía','[{"name":"Sara","age":12},{"name":"Juan","age":9},{"name":"Tobías","age":6},{"name":"Juan","age":5}]'::jsonb,true),
(1007,'Emanuel','Ríos Vera','mex','México','Guadalajara',5043,'Comunidad Gracia y Verdad Guadalajara','c2',null,'2026-10-12','Conversar sobre ancianos provisionales','coordinator','2026-12-03','2026-11-01','Sitio web','{}'::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1980-05-08','Abigail','[]'::jsonb,true),
(1008,'Emanuel','Acosta Sandoval','mex','México','Guadalajara',null,'Iglesia Puerta Abierta Guadalajara','rec',null,'2026-10-27','Enviar información de la red','coordinator','2026-11-26','2026-11-21','Sitio web','{}'::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1988-01-08','Mariela','[{"name":"Sara","age":3},{"name":"Clara","age":2}]'::jsonb,true),
(1009,'Benjamín','Acosta Molina','mex','México','Mérida',null,'Iglesia Sola Fe Mérida','ent',null,'2026-10-05','Conversar sobre aplicar al Assessment','coordinator','2026-11-09','2026-11-23','Recomendación de un pastor',array['Entrenamiento en su iglesia local']::text[],'Pr. Tomás Grün','Iglesia Gracia del Sur (ejemplo)','1979-05-13','Elena','[{"name":"Elías","age":14},{"name":"Benjamín","age":11},{"name":"Tobías","age":6}]'::jsonb,true),
(1010,'Samuel','Herrera Montoya','mex','México','Mérida',5044,'Iglesia Cristo Rey Mérida','c2',null,'2026-07-10','Conversar sobre ancianos provisionales','coordinator','2026-12-20','2026-10-19','Sitio web','{}'::text[],'Pr. Mauricio Lenz','Iglesia Bautista Central (ejemplo)','1992-02-12','Valeria','[{"name":"Emma","age":11},{"name":"Sara","age":10},{"name":"Martina","age":7},{"name":"Mateo","age":1}]'::jsonb,true),
(1011,'Marcos','Aguilar Duarte','mex','México','Mérida',null,'Comunidad Emanuel Mérida','ent',null,'2026-10-04','Revisar avance de la Residencia','mentor','2026-12-11','2026-10-21','Sitio web',array['Seminario','Pasantía']::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1983-02-28','Rebeca','[]'::jsonb,true),
(1012,'Andrés','Vargas Fuentes','mex','México','Monterrey',null,'Iglesia La Roca Monterrey','ass',3,'2026-10-07','Enviar invitación 2 meses antes','coordinator','2026-12-14','2026-11-22','Redes sociales','{}'::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1984-09-14','Paula','[]'::jsonb,true),
(1013,'Emanuel','Ortega Molina','mex','México','Ciudad de México',null,'Iglesia Evangelio Vivo Ciudad de México','ent',null,'2026-07-25','Conversar sobre aplicar al Assessment','coordinator','2026-11-25','2026-11-23','Recomendación de un pastor',array['Escuela de plantadores','Entrenamiento en su iglesia local']::text[],'Pr. Rafael Ibarra','Comunidad Reforma (ejemplo)','1985-01-08','Valeria','[{"name":"Mateo","age":17},{"name":"Tobías","age":4}]'::jsonb,true),
(1014,'Emanuel','Salazar Montoya','mex','México','Ciudad de México',null,'Iglesia La Roca Ciudad de México','ass',2,'2026-06-30','Revisar formulario «Antecedentes»','coordinator','2026-11-28','2026-11-03','Iglesia A29 que envía','{}'::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1994-02-01','Valeria','[{"name":"Mateo","age":12}]'::jsonb,true),
(1015,'Elías','Medina Molina','car','Jamaica','Kingston',null,'Comunidad Gracia y Verdad Kingston','ass',2,'2026-10-07','Llamada de seguimiento','coordinator','2026-12-24','2026-11-11','Recomendación de un pastor','{}'::text[],'Pr. Diego Saravia','Iglesia Bautista Central (ejemplo)','1996-07-28','Sofía','[{"name":"Benjamín","age":11}]'::jsonb,true),
(1016,'Mateo','Benítez Fuentes','car','Haití','Puerto Príncipe',null,'Iglesia Nueva Esperanza Puerto Príncipe','ass',2,'2026-09-06','Llamada de seguimiento','coordinator','2026-11-12','2026-11-04','Iglesia A29 que envía','{}'::text[],'Pr. Diego Saravia','Comunidad Reforma (ejemplo)','1988-12-22','Paula','[{"name":"Tobías","age":9},{"name":"Mateo","age":4},{"name":"Elías","age":4}]'::jsonb,true),
(1017,'Marcos','Salazar Cordero','car','Puerto Rico','San Juan',null,'Comunidad Gracia y Verdad San Juan','ent',null,'2026-11-04','Confirmar inscripción a la Pasantía','planter','2026-12-25','2026-10-29','Iglesia A29 que envía',array['Residencia']::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1982-06-01','Abigail','[{"name":"Mateo","age":8},{"name":"Emma","age":8},{"name":"Clara","age":4}]'::jsonb,true),
(1018,'Daniel','Vera Quiroga','car','República Dominicana','Santo Domingo',5045,'Iglesia Sola Fe Santo Domingo','c2',null,'2026-08-03','Revisar plan de autofinanciamiento','mentor','2026-12-25','2026-10-25','Recomendación de un pastor','{}'::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1994-09-22','Rebeca','[{"name":"Sara","age":17},{"name":"Benjamín","age":12},{"name":"Tobías","age":11},{"name":"Lía","age":9}]'::jsonb,true),
(1019,'Ezequiel','Rojas Sandoval','car','Trinidad y Tobago','Puerto España',null,'Comunidad Redención Puerto España','ass',3,'2026-07-29','Asignar a una evaluación presencial','coordinator','2026-11-26','2026-11-22','Sitio web','{}'::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1992-09-04','Mariela','[{"name":"Ana Paula","age":6},{"name":"Simón","age":5}]'::jsonb,true),
(1020,'Nicolás','Cabrera Duarte','car','Trinidad y Tobago','Puerto España',null,'Iglesia Cristo Rey Puerto España','c1',null,'2026-09-30','Confirmar fecha del primer servicio','planter','2026-12-26','2026-11-05','Recomendación de un pastor','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1979-06-24','Natalia','[{"name":"Elías","age":3},{"name":"Emma","age":1}]'::jsonb,true),
(1021,'Tomás','Ríos Aguilar','car','Haití','Puerto Príncipe',null,'Iglesia La Roca Puerto Príncipe','ass',2,'2026-08-06','Revisar formulario «Antecedentes»','coordinator','2026-12-16','2026-10-17','Sitio web','{}'::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1985-01-07','Raquel','[]'::jsonb,true),
(1022,'Ezequiel','Ramírez Sandoval','car','República Dominicana','Santiago',null,'Iglesia Semilla Santiago','ent',null,'2026-07-26','Conversar sobre aplicar al Assessment','coordinator','2026-11-14','2026-10-20','Conferencia A29',array['Escuela de plantadores']::text[],'Pr. Mauricio Lenz','Iglesia Bautista Central (ejemplo)','1990-09-12','Elena','[{"name":"Sara","age":16},{"name":"Benjamín","age":6}]'::jsonb,true),
(1023,'Andrés','Vera Ríos','cam','Guatemala','Ciudad de Guatemala',null,'Comunidad Gracia y Verdad Ciudad de Guatemala','ent',null,'2026-07-04','Revisar avance de la Residencia','mentor','2026-11-27','2026-10-28','Recomendación de un pastor',array['Pasantía']::text[],'Pr. Óscar Villalba','Iglesia Bautista Central (ejemplo)','1981-02-28','Julieta','[]'::jsonb,true),
(1024,'Felipe','Cordero Ferreyra','cam','Belice','Belmopán',5046,'Iglesia Puerta Abierta Belmopán','c2',null,'2026-11-01','Preparar informe anual de la iglesia','planter','2026-12-03','2026-11-14','Recomendación de un pastor','{}'::text[],'Pr. Tomás Grün','Iglesia Gracia del Sur (ejemplo)','1981-09-25','Paula','[{"name":"Benjamín","age":15}]'::jsonb,true),
(1025,'Lucas','Acosta Ríos','cam','Belice','Belmopán',5047,'Iglesia Ciudad de Dios Belmopán','c2',null,'2026-09-27','Revisar plan de autofinanciamiento','mentor','2026-12-02','2026-10-27','Conferencia A29','{}'::text[],'Pr. Mauricio Lenz','Iglesia Esperanza Viva (ejemplo)','1981-11-01','Julieta','[{"name":"Tobías","age":11}]'::jsonb,true),
(1026,'Esteban','Molina Ferreyra','cam','Costa Rica','Heredia',5048,'Comunidad Emanuel Heredia','c2',null,'2026-09-22','Conversar sobre ancianos provisionales','coordinator','2026-11-15','2026-11-09','Iglesia A29 que envía','{}'::text[],'Pr. Tomás Grün','Comunidad Reforma (ejemplo)','1991-08-11','Abigail','[{"name":"Tobías","age":10},{"name":"Benjamín","age":6},{"name":"Mateo","age":4},{"name":"Sara","age":4}]'::jsonb,true),
(1027,'Daniel','Peña Vargas','cam','Costa Rica','Heredia',null,'Iglesia Gracia Heredia','ent',null,'2026-06-28','Conversar sobre aplicar al Assessment','coordinator','2026-11-20','2026-11-09','Iglesia A29 que envía',array['Entrenamiento en su iglesia local']::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1993-02-07','Raquel','[]'::jsonb,true),
(1028,'Sergio','Acosta Ferreyra','cam','Belice','Belmopán',null,'Iglesia Nueva Esperanza Belmopán','ass',2,'2026-09-22','Terminar formulario «Plantación»','planter','2026-12-17','2026-10-25','Iglesia A29 que envía','{}'::text[],'Pr. Diego Saravia','Iglesia Gracia del Sur (ejemplo)','1984-01-07','Paula','[{"name":"Emma","age":17},{"name":"Lía","age":4},{"name":"Ana Paula","age":2}]'::jsonb,true),
(1029,'Andrés','Molina Rojas','cam','El Salvador','San Salvador',5049,'Iglesia Evangelio Vivo San Salvador','c2',null,'2026-10-29','Conversar sobre ancianos provisionales','coordinator','2026-11-13','2026-11-08','Conferencia A29','{}'::text[],'Pr. Mauricio Lenz','Iglesia Gracia del Sur (ejemplo)','1984-06-14','Carolina','[{"name":"Elías","age":11},{"name":"Clara","age":10},{"name":"Mateo","age":6},{"name":"Tobías","age":4}]'::jsonb,true),
(1030,'Mateo','Medina Rojas','cam','Honduras','Tegucigalpa',null,'Iglesia El Camino Tegucigalpa','ass',1,'2026-08-09','Completar la aplicación inicial','planter','2026-12-11','2026-11-21','Sitio web','{}'::text[],'Pr. Óscar Villalba','Iglesia Esperanza Viva (ejemplo)','1997-02-14','Natalia','[{"name":"Martina","age":15}]'::jsonb,true),
(1031,'Lucas','Escobar Rojas','cam','Honduras','San Pedro Sula',null,'Comunidad Emanuel San Pedro Sula','ass',1,'2026-10-09','Completar la aplicación inicial','planter','2026-11-11','2026-11-17','Sitio web','{}'::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1990-05-18','Ana','[{"name":"Mateo","age":14},{"name":"Ana Paula","age":12},{"name":"Clara","age":7},{"name":"Mateo","age":2}]'::jsonb,true),
(1032,'Caleb','Ortega Duarte','cam','Costa Rica','San José',null,'Iglesia Semilla San José','rec',null,'2026-09-30','Enviar información de la red','coordinator','2026-12-10','2026-11-19','Conferencia A29','{}'::text[],'Pr. Mauricio Lenz','Iglesia Bautista Central (ejemplo)','1995-11-03','Elena','[{"name":"Emma","age":13}]'::jsonb,true),
(1033,'Benjamín','Salazar Peña','cam','Belice','Belmopán',null,'Iglesia Evangelio Vivo Belmopán','ass',1,'2026-08-03','Completar la aplicación inicial','planter','2026-11-16','2026-11-25','Iglesia A29 que envía','{}'::text[],'Pr. Tomás Grün','Iglesia Gracia del Sur (ejemplo)','1980-02-07','Paula','[{"name":"Lía","age":10}]'::jsonb,true),
(1034,'Josué','Aguilar Duarte','cam','Honduras','Tegucigalpa',5050,'Iglesia Evangelio Vivo Tegucigalpa','c2',null,'2026-09-02','Conversar sobre ancianos provisionales','coordinator','2026-12-12','2026-10-26','Sitio web','{}'::text[],'Pr. Mauricio Lenz','Iglesia Gracia del Sur (ejemplo)','1987-09-07','Paula','[{"name":"Mateo","age":15},{"name":"Benjamín","age":11},{"name":"Sara","age":2},{"name":"Tobías","age":1}]'::jsonb,true),
(1035,'Tomás','Rojas Montoya','atl','Venezuela','Maracaibo',null,'Iglesia La Roca Maracaibo','ent',null,'2026-06-24','Conversar sobre aplicar al Assessment','coordinator','2026-12-09','2026-10-20','Iglesia A29 que envía',array['Entrenamiento en su iglesia local']::text[],'Pr. Mauricio Lenz','Iglesia Esperanza Viva (ejemplo)','1991-04-18','Sofía','[{"name":"Clara","age":9}]'::jsonb,true),
(1036,'Daniel','Vargas Ferreyra','atl','Venezuela','Caracas',5051,'Comunidad Redención Caracas','c2',null,'2026-10-24','Preparar informe anual de la iglesia','planter','2026-11-29','2026-11-01','Redes sociales','{}'::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1992-11-21','Abigail','[]'::jsonb,true),
(1037,'Joel','Cabrera Paredes','atl','Venezuela','Caracas',null,'Iglesia El Camino Caracas','ass',2,'2026-08-18','Llamada de seguimiento','coordinator','2026-11-23','2026-11-15','Conferencia A29','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1981-10-05','Sofía','[{"name":"Martina","age":13},{"name":"Martina","age":2}]'::jsonb,true),
(1038,'Gabriel','Navarro Quiroga','atl','Venezuela','Caracas',null,'Iglesia Evangelio Vivo Caracas','rec',null,'2026-08-30','Primera conversación por Zoom','coordinator','2026-11-23','2026-10-25','Recomendación de un pastor','{}'::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1991-01-14','Florencia','[]'::jsonb,true),
(1039,'Emanuel','Vargas Navarro','atl','Surinam','Paramaribo',5052,'Iglesia Semilla Paramaribo','c2',null,'2026-06-27','Conversar sobre ancianos provisionales','coordinator','2026-11-12','2026-11-18','Recomendación de un pastor','{}'::text[],'Pr. Diego Saravia','Iglesia Gracia del Sur (ejemplo)','1996-03-27','Carolina','[]'::jsonb,true),
(1040,'Felipe','Cordero Montoya','atl','Venezuela','Maracaibo',null,'Iglesia Semilla Maracaibo','ent',null,'2026-08-26','Confirmar inscripción a la Pasantía','planter','2026-11-14','2026-11-15','Iglesia A29 que envía',array['Pasantía']::text[],'Pr. Mauricio Lenz','Iglesia Esperanza Viva (ejemplo)','1985-10-01','Raquel','[{"name":"Sara","age":17},{"name":"Clara","age":8},{"name":"Clara","age":1}]'::jsonb,true),
(1041,'Rubén','Peña Ríos','atl','Venezuela','Maracaibo',null,'Comunidad Emanuel Maracaibo','ass',1,'2026-07-14','Completar la aplicación inicial','planter','2026-12-12','2026-11-22','Sitio web','{}'::text[],'Pr. Rafael Ibarra','Iglesia Esperanza Viva (ejemplo)','1993-08-12','Sofía','[]'::jsonb,true),
(1042,'Ignacio','Montoya Duarte','atl','Colombia','Ibagué',null,'Iglesia Gracia Ibagué','ass',3,'2026-10-09','Asignar a una evaluación presencial','coordinator','2026-12-13','2026-11-17','Sitio web','{}'::text[],'Pr. Mauricio Lenz','Iglesia Bautista Central (ejemplo)','1994-04-28','Abigail','[{"name":"Lía","age":11},{"name":"Ana Paula","age":5}]'::jsonb,true),
(1043,'Elías','Cordero Navarro','atl','Venezuela','Caracas',null,'Iglesia Puerta Abierta Caracas','c1',null,'2026-10-27','Reunión con su mentor sobre condiciones','mentor','2026-12-05','2026-10-22','Recomendación de un pastor','{}'::text[],'Pr. Rafael Ibarra','Iglesia Esperanza Viva (ejemplo)','1988-06-15','Paula','[{"name":"Sara","age":6},{"name":"Martina","age":4}]'::jsonb,true),
(1044,'Samuel','Salazar Ortega','atl','Colombia','Cali',null,'Iglesia Cristo Rey Cali','ent',null,'2026-07-19','Confirmar inscripción a la Pasantía','planter','2026-12-08','2026-11-24','Iglesia A29 que envía',array['Escuela de plantadores']::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1984-06-07','Sofía','[{"name":"Emma","age":17},{"name":"Mateo","age":14},{"name":"Ana Paula","age":12}]'::jsonb,true),
(1045,'Jonatán','Benítez Escobar','atl','Guyana','Georgetown',null,'Iglesia El Camino Georgetown','ent',null,'2026-10-26','Confirmar inscripción a la Pasantía','planter','2026-12-20','2026-11-19','Recomendación de un pastor',array['Residencia','Entrenamiento en su iglesia local']::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1982-08-27','Raquel','[]'::jsonb,true),
(1046,'Benjamín','Cordero Salazar','atl','Guyana','Georgetown',null,'Iglesia Cristo Rey Georgetown','c1',null,'2026-07-15','Reunión con su mentor sobre condiciones','mentor','2026-12-25','2026-11-15','Iglesia A29 que envía','{}'::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1989-01-08','Sofía','[{"name":"Clara","age":3}]'::jsonb,true),
(1047,'Ezequiel','Montoya Escobar','atl','Colombia','Cali',5053,'Comunidad Gracia y Verdad Cali','c2',null,'2026-10-01','Revisar plan de autofinanciamiento','mentor','2026-12-18','2026-11-08','Conferencia A29','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1991-06-18','Elena','[{"name":"Clara","age":7},{"name":"Ana Paula","age":5}]'::jsonb,true),
(1048,'Mateo','Acosta Castillo','and','Perú','Trujillo',5054,'Iglesia Ciudad de Dios Trujillo','c2',null,'2026-07-24','Conversar sobre ancianos provisionales','coordinator','2026-12-14','2026-10-23','Sitio web','{}'::text[],'Pr. Tomás Grün','Iglesia Esperanza Viva (ejemplo)','1987-05-10','Sofía','[{"name":"Mateo","age":14}]'::jsonb,true),
(1049,'Gabriel','Ferreyra Benítez','and','Perú','Lima',null,'Iglesia Nueva Esperanza Lima','rec',null,'2026-07-26','Enviar información de la red','coordinator','2026-12-22','2026-11-11','Redes sociales','{}'::text[],'Pr. Óscar Villalba','Iglesia Gracia del Sur (ejemplo)','1989-12-01','Mariela','[{"name":"Tobías","age":13},{"name":"Ana Paula","age":9},{"name":"Clara","age":2},{"name":"Sara","age":2}]'::jsonb,true),
(1050,'Samuel','Montoya Ríos','and','Bolivia','Santa Cruz',null,'Iglesia Cristo Rey Santa Cruz','ass',3,'2026-08-01','Enviar invitación 2 meses antes','coordinator','2026-11-27','2026-11-22','Conferencia A29','{}'::text[],'Pr. Diego Saravia','Iglesia Bautista Central (ejemplo)','1982-06-26','Mariela','[{"name":"Lía","age":9},{"name":"Juan","age":6},{"name":"Sara","age":1}]'::jsonb,true),
(1051,'Mateo','Montoya Navarro','and','Bolivia','Santa Cruz',null,'Iglesia Nueva Esperanza Santa Cruz','ent',null,'2026-07-21','Conversar sobre aplicar al Assessment','coordinator','2026-11-16','2026-11-15','Sitio web',array['Entrenamiento en su iglesia local']::text[],'Pr. Rafael Ibarra','Comunidad Reforma (ejemplo)','1984-12-10','Paula','[]'::jsonb,true),
(1052,'Daniel','Quiroga Fuentes','and','Bolivia','Santa Cruz',null,'Iglesia Sola Fe Santa Cruz','ass',2,'2026-06-30','Revisar formulario «Antecedentes»','coordinator','2026-11-27','2026-10-25','Recomendación de un pastor','{}'::text[],'Pr. Óscar Villalba','Iglesia Bautista Central (ejemplo)','1997-02-07','Abigail','[{"name":"Tobías","age":16},{"name":"Benjamín","age":11},{"name":"Elías","age":6}]'::jsonb,true),
(1053,'Caleb','Acosta Vargas','and','Bolivia','Santa Cruz',5055,'Iglesia Sola Fe Santa Cruz','c2',null,'2026-08-28','Conversar sobre ancianos provisionales','coordinator','2026-12-18','2026-11-19','Redes sociales','{}'::text[],'Pr. Diego Saravia','Iglesia Gracia del Sur (ejemplo)','1981-05-15','Natalia','[{"name":"Clara","age":17},{"name":"Lía","age":7}]'::jsonb,true),
(1054,'Martín','Montoya Ríos','and','Ecuador','Quito',null,'Iglesia Gracia Quito','ass',3,'2026-08-09','Asignar a una evaluación presencial','coordinator','2026-12-13','2026-10-23','Redes sociales','{}'::text[],'Pr. Mauricio Lenz','Comunidad Reforma (ejemplo)','1990-09-10','Rebeca','[{"name":"Tobías","age":5}]'::jsonb,true),
(1055,'Sergio','Salazar Sandoval','and','Ecuador','Quito',null,'Iglesia Semilla Quito','ent',null,'2026-07-27','Revisar avance de la Residencia','mentor','2026-12-02','2026-10-25','Redes sociales',array['Entrenamiento en su iglesia local']::text[],'Pr. Mauricio Lenz','Iglesia Gracia del Sur (ejemplo)','1991-02-14','Paula','[{"name":"Lía","age":13},{"name":"Benjamín","age":6},{"name":"Simón","age":5},{"name":"Elías","age":3}]'::jsonb,true),
(1056,'Ignacio','Duarte Navarro','and','Ecuador','Guayaquil',null,'Comunidad Redención Guayaquil','rec',null,'2026-08-05','Conectar con un pastor A29 de su ciudad','coordinator','2026-12-02','2026-10-21','Iglesia A29 que envía','{}'::text[],'Pr. Rafael Ibarra','Comunidad Reforma (ejemplo)','1982-11-20','Natalia','[{"name":"Clara","age":4},{"name":"Juan","age":4}]'::jsonb,true),
(1057,'Benjamín','Herrera Aguilar','cs','Uruguay','Montevideo',null,'Iglesia Semilla Montevideo','ass',1,'2026-07-25','Completar la aplicación inicial','planter','2026-11-09','2026-11-25','Redes sociales','{}'::text[],'Pr. Diego Saravia','Iglesia Bautista Central (ejemplo)','1984-11-02','Raquel','[{"name":"Tobías","age":13},{"name":"Ana Paula","age":10},{"name":"Elías","age":9}]'::jsonb,true),
(1058,'Martín','Cordero Acosta','cs','Uruguay','Montevideo',null,'Comunidad Gracia y Verdad Montevideo','rec',null,'2026-10-03','Enviar información de la red','coordinator','2026-11-12','2026-11-07','Sitio web','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1996-03-01','Mariela','[{"name":"Tobías","age":11},{"name":"Martina","age":7},{"name":"Tobías","age":5},{"name":"Clara","age":2}]'::jsonb,true),
(1059,'Elías','Fuentes Benítez','cs','Chile','Concepción',null,'Iglesia Pan de Vida Concepción','ent',null,'2026-08-15','Conversar sobre aplicar al Assessment','coordinator','2026-12-07','2026-11-19','Sitio web',array['Seminario']::text[],'Pr. Tomás Grün','Iglesia Gracia del Sur (ejemplo)','1997-12-13','Florencia','[{"name":"Benjamín","age":14},{"name":"Benjamín","age":6},{"name":"Tobías","age":1}]'::jsonb,true),
(1060,'Daniel','Sandoval Navarro','cs','Argentina','Buenos Aires',null,'Iglesia El Camino Buenos Aires','rec',null,'2026-10-01','Enviar información de la red','coordinator','2026-12-04','2026-10-26','Conferencia A29','{}'::text[],'Pr. Diego Saravia','Iglesia Gracia del Sur (ejemplo)','1996-04-10','Sofía','[]'::jsonb,true),
(1061,'Samuel','Fuentes Benítez','cs','Argentina','Buenos Aires',null,'Comunidad Gracia y Verdad Buenos Aires','rec',null,'2026-07-03','Primera conversación por Zoom','coordinator','2026-11-15','2026-11-17','Recomendación de un pastor','{}'::text[],'Pr. Óscar Villalba','Comunidad Reforma (ejemplo)','1981-11-22','Elena','[{"name":"Lía","age":14},{"name":"Ana Paula","age":6},{"name":"Simón","age":6},{"name":"Tobías","age":1}]'::jsonb,true),
(1062,'Gabriel','Ferreyra Ríos','cs','Argentina','Buenos Aires',null,'Iglesia Nueva Esperanza Buenos Aires','ass',2,'2026-09-15','Llamada de seguimiento','coordinator','2026-11-11','2026-11-23','Sitio web','{}'::text[],'Pr. Rafael Ibarra','Comunidad Reforma (ejemplo)','1982-03-11','Natalia','[{"name":"Ana Paula","age":17},{"name":"Emma","age":15},{"name":"Mateo","age":12}]'::jsonb,true),
(1063,'Elías','Duarte Herrera','cs','Uruguay','Montevideo',null,'Iglesia Cristo Rey Montevideo','c1',null,'2026-08-18','Enviar avance de condiciones','planter','2026-12-24','2026-11-20','Redes sociales','{}'::text[],'Pr. Rafael Ibarra','Iglesia Gracia del Sur (ejemplo)','1979-06-06','Natalia','[{"name":"Ana Paula","age":17}]'::jsonb,true),
(1064,'Caleb','Quiroga Vargas','cs','Paraguay','Asunción',null,'Iglesia Sola Fe Asunción','rec',null,'2026-10-24','Conectar con un pastor A29 de su ciudad','coordinator','2026-11-25','2026-11-10','Recomendación de un pastor','{}'::text[],'Pr. Diego Saravia','Iglesia Bautista Central (ejemplo)','1984-10-15','Noemí','[]'::jsonb,true),
(1065,'Josué','Molina Fuentes','cs','Paraguay','Asunción',null,'Iglesia Nueva Esperanza Asunción','ass',1,'2026-07-07','Completar la aplicación inicial','planter','2026-11-23','2026-10-20','Sitio web','{}'::text[],'Pr. Tomás Grün','Iglesia Bautista Central (ejemplo)','1989-08-04','Florencia','[{"name":"Simón","age":11},{"name":"Mateo","age":10}]'::jsonb,true),
(1066,'Caleb','Vargas Fuentes','cs','Chile','Santiago',null,'Iglesia Gracia Santiago','rec',null,'2026-07-19','Enviar información de la red','coordinator','2026-12-16','2026-11-11','Redes sociales','{}'::text[],'Pr. Rafael Ibarra','Iglesia Esperanza Viva (ejemplo)','1995-12-02','Noemí','[{"name":"Benjamín","age":15},{"name":"Juan","age":2}]'::jsonb,true),
(1067,'Sergio','Medina Sandoval','cs','Chile','Santiago',null,'Iglesia Nueva Esperanza Santiago','c1',null,'2026-08-24','Confirmar fecha del primer servicio','planter','2026-11-13','2026-11-01','Conferencia A29','{}'::text[],'Pr. Rafael Ibarra','Comunidad Reforma (ejemplo)','1982-01-13','Julieta','[{"name":"Ana Paula","age":17},{"name":"Ana Paula","age":14}]'::jsonb,true);

insert into public.people (id, first_name, last_name, region_id, country, city, church_id, spouse_name, is_example) overriding system value values
(1068,'Jonatán','Vera Castillo','mex','México','Puebla',5001,'Sofía',true),
(1069,'Elías','Navarro Herrera','mex','México','Mérida',5002,'Carolina',true),
(1070,'Ezequiel','Paredes Salazar','mex','México','Mérida',5002,'Mariela',true),
(1071,'Ezequiel','Cordero Ríos','mex','México','Guadalajara',5003,'Lucía',true),
(1072,'Andrés','Ortega Vargas','mex','México','Monterrey',5004,'Paula',true),
(1073,'Martín','Quiroga Ramírez','mex','México','Ciudad de México',5005,'Mariela',true),
(1074,'Jonatán','Quiroga Rojas','mex','México','Mérida',5006,'Paula',true),
(1075,'Josué','Castillo Peña','mex','México','Mérida',5006,'Sofía',true),
(1076,'Caleb','Medina Sandoval','mex','México','Monterrey',5007,'Elena',true),
(1077,'Hernán','Rojas Paredes','mex','México','Ciudad de México',5008,'Paula',true),
(1078,'Nicolás','Molina Montoya','mex','México','Mérida',5009,'Valeria',true),
(1079,'Rodrigo','Montoya Vargas','car','Trinidad y Tobago','Puerto España',5010,'Lucía',true),
(1080,'Felipe','Duarte Ramírez','car','Trinidad y Tobago','Puerto España',5010,'Natalia',true),
(1081,'Rubén','Peña Acosta','car','Jamaica','Kingston',5011,'Rebeca',true),
(1082,'Martín','Molina Salazar','car','Puerto Rico','San Juan',5012,'Mariela',true),
(1083,'Emanuel','Ramírez Castillo','car','República Dominicana','Santiago',5013,'Raquel',true),
(1084,'Josué','Sandoval Aguilar','car','República Dominicana','Santiago',5014,'Natalia',true),
(1085,'Hernán','Ríos Herrera','car','República Dominicana','Santiago',5014,'Abigail',true),
(1086,'Martín','Cabrera Acosta','cam','Honduras','San Pedro Sula',5015,'Mariela',true),
(1087,'Elías','Molina Aguilar','cam','Costa Rica','San José',5016,'Ana',true),
(1088,'Ignacio','Peña Ríos','cam','Belice','Belmopán',5017,'Paula',true),
(1089,'Josué','Navarro Herrera','cam','Nicaragua','Managua',5018,'Noemí',true),
(1090,'Rodrigo','Fuentes Cabrera','cam','Nicaragua','Managua',5018,'Rebeca',true),
(1091,'Daniel','Fuentes Salazar','cam','Honduras','Tegucigalpa',5019,'Lucía',true),
(1092,'Sergio','Ortega Sandoval','cam','Honduras','San Pedro Sula',5020,'Valeria',true),
(1093,'Hernán','Escobar Vera','cam','Honduras','San Pedro Sula',5021,'Lucía',true),
(1094,'Gabriel','Ferreyra Paredes','atl','Colombia','Ibagué',5022,'Rebeca',true),
(1095,'Caleb','Medina Ríos','atl','Colombia','Ibagué',5022,'Carolina',true),
(1096,'Rodrigo','Vera Escobar','atl','Colombia','Medellín',5023,'Raquel',true),
(1097,'Daniel','Cordero Peña','atl','Guyana','Georgetown',5024,'Abigail',true),
(1098,'Sergio','Vargas Acosta','atl','Venezuela','Maracaibo',5025,'Raquel',true),
(1099,'Lucas','Quiroga Peña','atl','Venezuela','Caracas',5026,'Mariela',true),
(1100,'Martín','Ferreyra Sandoval','atl','Venezuela','Caracas',5026,'Elena',true),
(1101,'Nicolás','Benítez Vargas','atl','Guyana','Georgetown',5027,'Mariela',true),
(1102,'Nicolás','Fuentes Rojas','atl','Guyana','Georgetown',5028,'Lucía',true),
(1103,'Gabriel','Aguilar Cordero','atl','Surinam','Paramaribo',5029,'Abigail',true),
(1104,'Gabriel','Benítez Vargas','and','Perú','Lima',5030,'Raquel',true),
(1105,'Elías','Vera Ríos','and','Perú','Lima',5030,'Abigail',true),
(1106,'Andrés','Escobar Ferreyra','and','Bolivia','La Paz',5031,'Mariela',true),
(1107,'Samuel','Peña Ramírez','and','Ecuador','Guayaquil',5032,'Natalia',true),
(1108,'Nicolás','Cabrera Vera','and','Perú','Arequipa',5033,'Paula',true),
(1109,'Lucas','Ortega Herrera','and','Ecuador','Quito',5034,'Ana',true),
(1110,'Andrés','Cabrera Medina','and','Ecuador','Quito',5034,'Lucía',true),
(1111,'Gabriel','Ramírez Ríos','cs','Argentina','Buenos Aires',5035,'Valeria',true),
(1112,'Isaac','Vera Rojas','cs','Paraguay','Asunción',5036,'Abigail',true),
(1113,'Joel','Medina Salazar','cs','Chile','Concepción',5037,'Natalia',true),
(1114,'Hernán','Cabrera Ortega','cs','Argentina','Buenos Aires',5038,'Elena',true),
(1115,'Mateo','Rojas Benítez','cs','Argentina','Buenos Aires',5038,'Natalia',true),
(1116,'Lucas','Fuentes Ríos','cs','Uruguay','Montevideo',5039,'Rebeca',true),
(1117,'Emanuel','Cabrera Ortega','cs','Uruguay','Montevideo',5040,'Natalia',true),
(1118,'Jonatán','Ortega Quiroga','cs','Chile','Concepción',5041,'Rebeca',true),
(1119,'Felipe','Vargas Cordero','cs','Chile','Concepción',5042,'Raquel',true),
(1120,'Jonatán','Quiroga Montoya','cs','Chile','Concepción',5042,'Raquel',true);

-- Datos derivados (todos inventados)
update public.churches c set website = left(regexp_replace(lower(translate(c.name, 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g'), 14) || '.ejemplo.org',
  social = jsonb_build_object('instagram', '@' || left(regexp_replace(lower(translate(c.name, 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g'), 18), 'facebook', 'página de ejemplo', 'youtube', 'canal de ejemplo')
where c.is_example;
update public.people p set
  email = regexp_replace(lower(translate(p.first_name, 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g') || '.' || regexp_replace(lower(translate(split_part(p.last_name, ' ', 1), 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g') || '@ejemplo.org',
  whatsapp = '+000 0000 0000'
where p.is_example;
update public.people p set
  social = jsonb_build_object('instagram', '@' || regexp_replace(lower(translate(p.first_name || split_part(p.last_name, ' ', 1), 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g'), 'facebook', p.first_name || ' ' || split_part(p.last_name, ' ', 1), 'linkedin', 'perfil'),
  spouse_email = regexp_replace(lower(translate(p.spouse_name, 'áéíóúñüÁÉÍÓÚÑÜ', 'aeiounuAEIOUNU')), '[^a-z0-9]+', '', 'g') || '@ejemplo.org', spouse_phone = '+000 0000 0000',
  assessment_type = case when p.stage in ('ass','c1','c2') then 'planter'::public.assessment_type end,
  recommendation = case when p.stage in ('c1','c2') then 'recommended_with_conditions'::public.recommendation end,
  recommendation_conditions = case when p.stage = 'c1' then 'Plan de financiamiento a 2 años; lecturas teológicas asignadas; equipo de liderazgo inicial.' end,
  mentor_name = case when p.stage in ('ent','c1','c2') then p.mentor_name end,
  cohort_id = case when p.stage in ('c1','c2') then (select id from public.cohorts k where k.region_id = p.region_id and k.is_example limit 1) end
where p.is_example and p.stage is not null;

insert into public.person_forms (person_id, form, status)
select p.id, f.form, (case
  when p.stage in ('rec','ent') then 'pending'
  when p.stage in ('c1','c2') then 'approved'
  when p.assessment_step = 1 then 'pending'
  when p.assessment_step = 3 then 'approved'
  when f.n <= 1 + (p.id % 2) then 'approved'
  when (p.id + f.n) % 2 = 0 then 'following' else 'pending' end)::public.form_status
from public.people p cross join (values ('A29 Values',1),('Usted y Acts 29',2),('Antecedentes',3),('Plantación',4)) f(form, n)
where p.is_example and p.stage is not null;

insert into public.person_private (person_id, bio_summary, form_highlights, strengths, growth_areas, questions_call, questions_forms, questions_eval, red_flags, internal_notes, ai_prepared)
select p.id,
  format('%s tiene %s años y sirve hace %s años en %s. Está casado con %s%s. Siente el llamado a plantar en %s y llegó a Acts 29 %s.',
    p.first_name, extract(year from age(date '2026-11-26', p.birth_date))::int, 3 + p.id % 13, p.sending_church, p.spouse_name,
    case jsonb_array_length(p.children) when 0 then '' when 1 then ' y tienen un hijo' else ' y tienen ' || jsonb_array_length(p.children) || ' hijos' end,
    p.city, case p.origin when 'Conferencia A29' then 'a través de una conferencia de la red' when 'Iglesia A29 que envía' then 'por medio de su iglesia que envía, que es parte de la red' when 'Sitio web' then 'por el sitio web' when 'Redes sociales' then 'por las redes sociales' else 'por recomendación de un pastor' end),
  case when f.ok then array(select x from unnest(array['Describe con claridad su llamado y su iglesia que envía lo confirma.','Entiende bien el evangelio; la eclesiología está menos desarrollada.','Su esposa apoya la plantación y pide acompañamiento para ella.','El plan financiero hoy depende de una sola iglesia que apoya.','Tiene experiencia sostenida en predicación expositiva.','Ya reúne un equipo inicial de 6 a 8 personas.','Conoce bien su ciudad y tiene un plan de alcance concreto.','Sus respuestas en «Antecedentes» son breves; conviene pedir más detalle.']) x order by md5(x || p.id || 'h') limit 3) else '{}' end,
  case when f.ok then array(select x from unnest(array['Llamado claro y confirmado por su iglesia','Predicación clara y centrada en Cristo','Matrimonio sólido y unido en la misión','Conocimiento profundo del contexto local','Capacidad de reunir y formar líderes','Humildad y disposición a ser enseñado']) x order by md5(x || p.id || 's') limit 3) else '{}' end,
  case when f.ok then array(select x from unnest(array['Plan de sostenimiento financiero','Eclesiología y gobierno de ancianos','Ritmo de descanso y cuidado de la familia','Delegación y formación de equipo','Estrategia de evangelismo más concreta']) x order by md5(x || p.id || 'g') limit 2) else '{}' end,
  array(select x from unnest(array['¿Cómo están tú y tu esposa con los tiempos del proceso?','¿Qué avances hubo con el equipo inicial desde la última conversación?','¿Qué apoyo concreto necesitas de la red en este momento?','¿Cómo ves el sostenimiento financiero del primer año?']) x order by md5(x || p.id || 'c') limit 3), array(select x from unnest(array['En «Antecedentes» mencionas una transición de iglesia: ¿puedes contar más?','¿Cómo entiendes el rol de los ancianos en una iglesia nueva?','¿Qué fuentes de sostenimiento tienes confirmadas por escrito?','¿Cómo participa tu esposa en la visión de la plantación?']) x order by md5(x || p.id || 'f') limit 3), array(select x from unnest(array['Cuéntanos de un conflicto en el ministerio que te costó y qué aprendiste.','¿Cómo cuidas tu vida devocional en temporadas de mucha carga?','Si en dos años la plantación no crece como esperas, ¿qué harías?','¿Qué hará distinta tu iglesia de las que ya hay en tu ciudad?']) x order by md5(x || p.id || 'e') limit 3),
  case when p.stage = 'ass' and p.id % 3 = 0 then array['Plan financiero con una sola fuente de apoyo (ejemplo)'] else '{}' end,
  case when p.stage = 'ass' and p.id % 3 = 0 then 'Nota interna de ejemplo: conversar con su iglesia que envía sobre el sostenimiento.' end,
  true
from public.people p
cross join lateral (select exists (select 1 from public.person_forms x where x.person_id = p.id and x.status = 'approved') ok) f
where p.is_example and p.stage is not null;

insert into public.person_events (person_id, occurred_on, kind, summary)
select p.id, p.last_contact_on - e.back::int, e.kind, e.txt
from public.people p cross join lateral (values
  (0, 'meeting', 'Reunión por Zoom con Facundo'),
  (4 + p.id % 9, case when p.stage = 'ass' then 'document' else 'message' end, case when p.stage = 'ass' then 'Subió documento: carta de recomendación' else 'Mensaje enviado desde la app' end),
  (20 + p.id % 21, 'stage', 'Pasó a ' || (select s.name from public.stages s where s.id = p.stage)),
  (60 + p.id % 61, 'email', 'Email «Solicitud inicial» enviado'),
  (130 + p.id % 71, 'contact', 'Primer contacto · origen: ' || p.origin)
) e(back, kind, txt)
where p.is_example and p.stage is not null;

insert into public.assessment_events (id, city, country, region_id, start_date, end_date, status, venue_type, venue_name, venue_address, is_example) overriding system value values
(7001, 'Lima', 'Perú', 'and', '2027-02-11', '2027-02-12', 'planned', 'church', 'Iglesia anfitriona de ejemplo', 'Miraflores, Lima', true),
(7002, 'Bogotá', 'Colombia', 'atl', '2026-11-13', '2026-11-14', 'done', null, null, null, true),
(7003, 'Monterrey', 'México', 'mex', '2026-07-09', '2026-07-10', 'done', null, null, null, true),
(7004, 'Ciudad de Guatemala', 'Guatemala', 'cam', '2026-04-16', '2026-04-17', 'done', null, null, null, true),
(7005, 'Asunción', 'Paraguay', 'cs', '2026-02-19', '2026-02-20', 'done', null, null, null, true);

insert into public.assessment_event_applicants (event_id, person_id) values (7001, 1012), (7001, 1019), (7001, 1042), (7001, 1050), (7001, 1054);

insert into public.assessment_event_applicants (event_id, person_id, recommendation) values (7002, 1005, 'recommended_with_conditions'), (7002, 1020, 'recommended_with_conditions'), (7002, 1043, 'recommended_with_conditions'), (7002, 1046, 'recommended_with_conditions'), (7002, 1063, 'recommended_with_conditions');

insert into public.assessment_event_evaluators (event_id, name, status) values (7001, 'Pr. Rafael Ibarra', 'confirmed'), (7001, 'Pr. Iván Ledesma', 'confirmed'), (7001, 'Pr. Gustavo Prieto', 'invited'), (7001, 'Pr. Diego Saravia', 'invited');

insert into public.activities (id, name, type, region_id, country, city, venue_type, venue_name, start_date, end_date, attendees, description, assessment_event_id, is_example) overriding system value values
(8001, 'Retiro de pastores Cono Sur', 'retreat', 'cs', 'Uruguay', 'Montevideo', 'retreat_center', 'Centro de retiros de ejemplo', '2026-10-17', '2026-10-19', 34, 'Retiro anual de pastores y esposas (ejemplo).', null, true),
(8002, 'Acts en tu ciudad · Tegucigalpa', 'acts_en_tu_ciudad', 'cam', 'Honduras', 'Tegucigalpa', 'church', 'Iglesia anfitriona de ejemplo', '2026-04-25', null, 60, 'Taller de un día sobre plantación (ejemplo).', null, true),
(8003, 'Taller Simeon Trust · Montevideo', 'simeon_trust', 'cs', 'Uruguay', 'Montevideo', 'church', 'Iglesia anfitriona de ejemplo', '2026-04-10', '2026-04-11', 45, 'Taller de predicación expositiva (ejemplo).', null, true),
(8004, 'Evaluación presencial · Bogotá', 'other', 'atl', 'Colombia', 'Bogotá', 'church', 'Iglesia anfitriona de ejemplo', '2026-11-13', '2026-11-14', 14, 'Evaluación presencial (ejemplo).', 7002, true),
(8005, 'Encuentro de cohort Andes', 'cohort_meeting', 'and', 'Perú', 'Lima', 'rented', 'Local de ejemplo', '2026-09-05', null, 18, 'Encuentro del cohort (ejemplo).', null, true);

insert into public.budgets (year, region_id, amount_usd) values (2026, 'mex', 9000), (2026, 'car', 6000), (2026, 'cam', 8000), (2026, 'atl', 8500), (2026, 'and', 7000), (2026, 'cs', 8000);

insert into public.expenses (region_id, activity_id, spent_on, category, amount_usd, detail, is_example) values
('cs', 8001, '2026-10-17', 'lodging', 1850, 'Alojamiento 2 noches (ejemplo)', true),
('cs', 8001, '2026-10-17', 'meals', 920, 'Comidas del retiro (ejemplo)', true),
('cs', 8003, '2026-04-10', 'honoraria', 600, 'Ofrenda a los maestros (ejemplo)', true),
('cam', 8002, '2026-04-25', 'venue', 250, 'Uso del salón (ejemplo)', true),
('cam', 8002, '2026-04-25', 'materials', 180, 'Impresión de materiales (ejemplo)', true),
('atl', 8004, '2026-11-13', 'travel', 1400, 'Pasajes de evaluadores (ejemplo)', true),
('and', 8005, '2026-09-05', 'venue', 300, 'Alquiler del local (ejemplo)', true);

select setval(pg_get_serial_sequence('public.cohorts', 'id'), (select max(id) from public.cohorts));

select setval(pg_get_serial_sequence('public.churches', 'id'), (select max(id) from public.churches));

select setval(pg_get_serial_sequence('public.people', 'id'), (select max(id) from public.people));

select setval(pg_get_serial_sequence('public.assessment_events', 'id'), (select max(id) from public.assessment_events));

select setval(pg_get_serial_sequence('public.activities', 'id'), (select max(id) from public.activities));

commit;
