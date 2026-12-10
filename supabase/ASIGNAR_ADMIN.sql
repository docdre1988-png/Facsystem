-- Ejecutar en SQL Editor del proyecto de demostración.
-- Asigna exclusivamente el usuario confirmado a las tres sedes del seed.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '2798f8ac-7d0c-4e41-8477-114dddb2b815') THEN
    RAISE EXCEPTION 'El usuario no existe en este proyecto. Verifica su UID.';
  END IF;
  IF (SELECT count(*) FROM public.branches WHERE active AND id IN (
    '20000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003'
  )) <> 3 THEN
    RAISE EXCEPTION 'Faltan sedes activas. Revisa la instalación inicial.';
  END IF;
END $$;

INSERT INTO public.profiles (id, display_name)
VALUES ('2798f8ac-7d0c-4e41-8477-114dddb2b815', 'Administrador')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_branches (user_id, branch_id, role)
SELECT '2798f8ac-7d0c-4e41-8477-114dddb2b815'::uuid, id, 'admin'
FROM public.branches WHERE id IN (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003'
)
ON CONFLICT (user_id, branch_id) DO UPDATE SET role = EXCLUDED.role;

COMMIT;

SELECT b.name AS sede, ub.role AS rol
FROM public.user_branches ub JOIN public.branches b ON b.id = ub.branch_id
WHERE ub.user_id = '2798f8ac-7d0c-4e41-8477-114dddb2b815'
ORDER BY b.code;
