-- Phase 02+ Extension: Digital Agency Departments
-- Safe, additive migration. Preserves all existing departments and employee records.

INSERT INTO public.departments (name, description) VALUES
  ('Development', 'Software, Web, AI, DevOps, and QA Engineering'),
  ('Creative & Media', 'Video Production, Photography, Motion Graphics, and Content Creation'),
  ('Human Resources', 'People Operations, Recruitment, and Employee Relations')
ON CONFLICT (name) DO NOTHING;
