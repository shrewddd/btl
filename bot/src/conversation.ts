import { TRPCClientError } from "@trpc/client";
import type { Context, Filter, Keyboard } from "grammy";
import type { AdminApi, Sponsor } from "./api";
import {
  cancelKeyboard,
  confirmationKeyboard,
  languageKeyboard,
  menuKeyboard,
  sponsorKeyboard,
  sponsorPage,
} from "./keyboards";
import { defaultLanguage, languages, type Messages } from "./language";
import { parseSpins, resolveSponsor, sponsorList } from "./sponsors";

type Step =
  | { kind: "menu" | "settings" | "handle" }
  | { kind: "spins"; chat: Pick<Sponsor, "telegramId" | "handle"> }
  | { kind: "select"; sponsors: Sponsor[]; page: number }
  | { kind: "add" | "remove"; sponsor: Sponsor };

type TextContext = Filter<Context, "message:text">;

type Session = { step?: Step; language?: Messages };

export function createAdminConversation(api: AdminApi) {
  const sessions = new Map<number, Session>();
  return async (ctx: TextContext) => {
    const adminId = ctx.from.id;
    const text = ctx.message.text.trim();
    const start =
      text === "/admin" || (ctx.me.username && text.toLowerCase() === `/admin@${ctx.me.username.toLowerCase()}`);
    const session = sessions.get(adminId) ?? {};
    if (!start && !session.step) return;
    if (!(await api.admins.check.query({ adminId }))) {
      session.step = undefined;
      return;
    }
    sessions.set(adminId, session);
    const conversation = new AdminConversation(ctx, api, session);
    return conversation.handle(text, start ? undefined : session.step);
  };
}

class AdminConversation {
  private readonly adminId: number;
  private readonly messages: Messages;

  constructor(
    private readonly ctx: TextContext,
    private readonly api: AdminApi,
    private readonly session: Session,
  ) {
    this.adminId = ctx.from.id;
    this.messages = session.language ?? defaultLanguage(ctx.from.language_code);
  }

  private reply(message: string, keyboard?: Keyboard) {
    return this.ctx.reply(message, { reply_markup: keyboard, link_preview_options: { is_disabled: true } });
  }

  async handle(text: string, step?: Step) {
    const m = this.messages;
    if (!step || text === m.back || text === m.cancel) return this.home();
    try {
      switch (step.kind) {
        case "menu":
          return await this.handleMenu(text);
        case "settings": {
          const language = languages.find((l) => l.languageName === text);
          if (!language) return this.reply(m.language);
          this.session.language = language;
          return this.home(language.menu, language);
        }
        case "handle": {
          const chat = await resolveSponsor(this.ctx.api, text);
          if (!chat) return this.reply(m.invalidHandle);
          this.session.step = { kind: "spins", chat };
          return this.reply(m.askSpins, cancelKeyboard(m));
        }
        case "spins": {
          const spins = parseSpins(text);
          if (!spins) return this.reply(m.invalidSpins);
          return this.confirm("add", { ...step.chat, spins });
        }
        case "select": {
          const { sponsors, page } = step;
          const current = sponsorPage(sponsors, page);
          if (text === m.next && current.hasNext) return this.select(sponsors, page + 1);
          if (text === m.previous && current.hasPrevious) return this.select(sponsors, page - 1);
          const sponsor = current.entries.find((s) => text === `@${s.handle}`);
          return sponsor ? this.confirm("remove", sponsor) : this.reply(m.select);
        }
        case "add":
        case "remove": {
          if (text !== m.confirm) return this.confirm(step.kind, step.sponsor);
          if (step.kind === "add") await this.api.sponsors.add.mutate({ ...step.sponsor, adminId: this.adminId });
          else await this.api.sponsors.remove.mutate({ adminId: this.adminId, telegramId: step.sponsor.telegramId });
          return this.home(step.kind === "add" ? m.added : m.removed);
        }
      }
    } catch (error) {
      if (!(error instanceof TRPCClientError)) throw error;
      switch (error.data?.code) {
        case "FORBIDDEN":
          this.session.step = undefined;
          return;
        case "CONFLICT":
          return this.home(this.messages.duplicate);
        case "NOT_FOUND":
          return this.home(this.messages.missing);
        default:
          return this.home(this.messages.failed);
      }
    }
  }

  private home(message = this.messages.menu, language = this.messages) {
    this.session.step = { kind: "menu" };
    return this.reply(message, menuKeyboard(language));
  }

  private confirm(kind: "add" | "remove", sponsor: Sponsor) {
    this.session.step = { kind, sponsor };
    const m = this.messages;
    const prompt = kind === "add" ? m.confirmAdd : m.confirmRemove;
    return this.reply(`${prompt}\n\n📢 @${sponsor.handle}\n🎰 ${m.spins}: ${sponsor.spins}`, confirmationKeyboard(m));
  }

  private select(sponsors: Sponsor[], page: number) {
    this.session.step = { kind: "select", sponsors, page };
    return this.reply(this.messages.select, sponsorKeyboard(this.messages, sponsorPage(sponsors, page)));
  }

  private async handleMenu(text: string) {
    const m = this.messages;
    if (text === m.exit) {
      this.session.step = undefined;
      return this.ctx.reply(m.closed, { reply_markup: { remove_keyboard: true } });
    }
    if (text === m.settings) {
      this.session.step = { kind: "settings" };
      return this.reply(m.language, languageKeyboard(m));
    }
    if (text === m.add) {
      this.session.step = { kind: "handle" };
      return this.reply(m.handle, cancelKeyboard(m));
    }
    if (text !== m.list && text !== m.remove) return this.home();
    const sponsors = await this.api.sponsors.list.query({ adminId: this.adminId });
    if (!sponsors.length) return this.home(m.empty);
    if (text === m.remove) return this.select(sponsors, 0);
    const chunks = sponsorList(m, sponsors);
    const last = chunks.pop();
    for (const chunk of chunks) await this.reply(chunk);
    return this.home(last);
  }
}
