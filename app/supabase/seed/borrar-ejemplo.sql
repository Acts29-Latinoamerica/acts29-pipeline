-- Borra todos los datos de ejemplo (antes de cargar los reales)
begin;
delete from public.expenses where is_example;
delete from public.activities where is_example;
delete from public.assessment_events where is_example;
delete from public.people where is_example;
delete from public.churches where is_example;
delete from public.cohorts where is_example;
delete from public.budgets where year = 2026 and updated_by is null;
-- Cuentas de prueba (@ejemplo.test): se borran antes de cargar datos reales
delete from auth.users where email like '%@ejemplo.test';
commit;
