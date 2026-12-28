-- Admins can record a payment made through the church, alongside cash, Venmo
-- and PayPal. Only the allowed values change: payments are still written only
-- through record_payments(), which is Director/Admin only, and RLS is unchanged.
ALTER TABLE public.payments
  DROP CONSTRAINT payments_method_values,
  ADD CONSTRAINT payments_method_values
    CHECK (method IN ('cash', 'venmo', 'paypal', 'church'));
