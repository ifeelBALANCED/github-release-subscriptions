export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};
export type EmailSender = {
  send(input: SendEmailInput): Promise<void>;
};
