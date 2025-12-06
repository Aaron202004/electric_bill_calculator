-- 1. Create the billing_history table in the 'public' schema
CREATE TABLE public.billing_history (
    -- Primary key for unique identification of each record
    id bigint primary key generated always as identity,

    -- Foreign key linking the bill to the user who created it
    -- This MUST reference the 'auth.users' table for RLS to work
    user_id uuid references auth.users not null,

    -- Bill calculation details
    month text not null,
    kwh_usage numeric not null,
    kwh_rate numeric not null,
    total_bill numeric not null,

    -- Timestamp for when the record was saved
    calculated_at timestamp with time zone default now() not null
);

-- 2. Enable Row Level Security (RLS) on the table
-- RLS must be enabled to apply security policies
ALTER TABLE public.billing_history ENABLE ROW LEVEL SECURITY;

-- 3. Create RLS Policies to enforce user data isolation

-- POLICY 1: Allow logged-in users to SELECT (read/view) only their own records
CREATE POLICY "Users can view their own bill history"
ON public.billing_history
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- POLICY 2: Allow logged-in users to INSERT (save) a new bill record
-- The WITH CHECK ensures the 'user_id' they try to insert matches their authenticated ID
CREATE POLICY "Users can insert their own bill record"
ON public.billing_history
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

