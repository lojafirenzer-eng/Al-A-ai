-- =============================================================================
-- Endereço completo do criador (dado pessoal) em creator_private: só o dono e o admin leem
-- (políticas existentes da tabela). Aditiva e idempotente.
-- O cadastro exige o endereço no formulário; o banco garante formato e tamanho.
-- =============================================================================

alter table public.creator_private
  add column if not exists cep text not null default ''
    check (cep = '' or cep ~ '^[0-9]{8}$'),
  add column if not exists street text not null default ''
    check (char_length(street) <= 160),
  add column if not exists street_number text not null default ''
    check (char_length(street_number) <= 20),
  add column if not exists complement text not null default ''
    check (char_length(complement) <= 80),
  add column if not exists district text not null default ''
    check (char_length(district) <= 100),
  add column if not exists city text not null default ''
    check (char_length(city) <= 100);
