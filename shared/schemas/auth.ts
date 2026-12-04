import { z } from 'zod';
import { isPasswordValid, PASSWORD_MAX } from '../domain/password.js';
import { emailSchema } from './common.js';
import { ageOn, isValidCivilDate, MIN_AGE, todaySaoPaulo } from '../domain/age.js';

export const birthDateSchema = z
  .string({ error: 'Informe sua data de nascimento.' })
  .refine(isValidCivilDate, 'Data de nascimento inválida.')
  .refine((v) => ageOn(v, todaySaoPaulo()) <= 120 && v <= todaySaoPaulo(), 'Data de nascimento inválida.')
  .refine(
    (v) => ageOn(v, todaySaoPaulo()) >= MIN_AGE,
    `O Concurso Legacy é destinado a maiores de ${MIN_AGE} anos.`,
  );
export const birthDateUpdateSchema = z.object({ birthDate: birthDateSchema });

export const passwordSchema = z
  .string({ error: 'Informe a senha.' })
  .max(PASSWORD_MAX, 'Senha muito longa.')
  .refine(isPasswordValid, 'A senha não atende aos requisitos.');

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe seu nome (mín. 2 caracteres).').max(60, 'Nome muito longo.'),
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    birthDate: birthDateSchema,
    /** Token do Cloudflare Turnstile (quando o CAPTCHA está ativado no painel). */
    captchaToken: z.string().max(4096).optional(),
    acceptTerms: z.literal(true, { error: 'É necessário aceitar os termos e a política de privacidade.' }),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    path: ['passwordConfirm'],
    message: 'As senhas não coincidem.',
  });
export type SignupInput = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha.').max(PASSWORD_MAX),
  remember: z.boolean().optional().default(true),
});
export type LoginInput = z.input<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    path: ['passwordConfirm'],
    message: 'As senhas não coincidem.',
  });

export const verifyEmailSchema = z.object({ token: z.string().min(20).max(200) });

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Confirme sua senha.').max(PASSWORD_MAX),
  confirmation: z.literal('EXCLUIR', { error: 'Digite EXCLUIR para confirmar.' }),
});
