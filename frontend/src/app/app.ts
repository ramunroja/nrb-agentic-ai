
import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';

import {
  CommonModule,
  isPlatformBrowser
} from '@angular/common';

import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';

import {
  AiService,
  ChatResponse,
  UploadResponse
} from './ai.service';

import {
  AuthService,
  AuthUser
} from './auth.service';

// ==========================================
// INTERFACES
// ==========================================

interface ChatAttachment {
  name: string;
  url: string;
  mimeType: string;
  size: number;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  time: Date;
  attachment?: ChatAttachment;
}

interface ChatSession {
  id: number;
  title: string;
  messages: ChatMessage[];
}

interface UserProfile {
  name: string;
  email: string;
  status: string;
}

// ==========================================
// COMPONENT
// ==========================================

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {

  // ========================================
  // SERVICES
  // ========================================

  private readonly aiService = inject(AiService);
  private readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  // ========================================
  // AUTHENTICATION
  // ========================================

  isAuthenticated = false;
  authChecking = false;
  authLoading = false;

  isRegister = false;

  authUser: AuthUser | null = null;

  loginIdentifier = '';
  loginPassword = '';

  registerFullName = '';
  registerUsername = '';
  registerEmail = '';
  registerPassword = '';

  showPassword = false;
  authError = '';

  // ========================================
  // AI STATUS
  // ========================================

  aiResponse: ChatResponse | null = null;

  connected = false;
  model = 'llama3.2:1b';

  // ========================================
  // MESSAGE COMPOSER
  // ========================================

  message = '';

  loading = false;
  uploading = false;

  error = '';

  // ========================================
  // CHAT STATE
  // ========================================

  chats: ChatSession[] = [];

  activeChatId = 1;

  messages: ChatMessage[] = [];

  chatSearch = '';
  messageSearch = '';

  showMessageSearch = false;

  // ========================================
  // MENUS
  // ========================================

  showMenu = false;
  showProfile = false;

  // ========================================
  // ATTACHMENTS
  // ========================================

  selectedFile: File | null = null;

  selectedFileName = '';
  selectedFilePreview = '';

  selectedFileIsImage = false;

  private objectUrl = '';

  // ========================================
  // PROFILE
  // ========================================

  profile: UserProfile = {
    name: '',
    email: '',
    status: ''
  };

  // ========================================
  // INITIALIZATION
  // ========================================

  ngOnInit(): void {
    if (!this.isBrowser) {
      return;
    }

    // Do not display login or dashboard until
    // the saved session has been checked.
    this.restoreSession();
  }

  ngOnDestroy(): void {
    this.releasePreview();
  }

  // ========================================
  // RESTORE SESSION AFTER REFRESH
  // ========================================

  
private restoreSession(): void {

  const token = this.authService.token;

  // No saved session: show login immediately.
  if (!token) {
    this.isAuthenticated = false;
    this.authChecking = false;
    return;
  }

  this.authService.getMe(token)
    .pipe(
      timeout(8000),
      finalize(() => {
        this.authChecking = false;
      })
    )
    .subscribe({

      next: (response) => {

        if (response.success && response.user) {
          console.log('Session restored successfully');

          this.openDashboard(response.user);

        } else {
          this.authService.clearSession();
          this.isAuthenticated = false;
        }

      },

      error: (error) => {

        console.error(
          'Session restoration failed:',
          error.status || error.message
        );

        this.authService.clearSession();
        this.isAuthenticated = false;
        this.authUser = null;

      }

    });
}


  // ========================================
  // DASHBOARD INITIALIZATION
  // ========================================

  private openDashboard(user: AuthUser): void {
    this.authUser = user;

    this.profile = {
      name: user.fullName,
      email: user.email,
      status: user.accountStatus
    };

    this.isAuthenticated = true;
    this.authChecking = false;

    this.loadLocalChats();

    if (this.chats.length === 0) {
      this.createWelcomeChat();
    } else {
      const activeExists = this.chats.some(
        chat => chat.id === this.activeChatId
      );

      if (!activeExists) {
        this.activeChatId = this.chats[0].id;
      }

      this.selectChat(this.activeChatId);
    }

    this.checkConnection();
  }

  // ========================================
  // CHAT CREATION
  // ========================================

  private createWelcomeChat(): void {
    const welcomeMessage: ChatMessage = {
      role: 'assistant',
      content:
        'Welcome to NRB Agentic AI Platform! How can I help you today?',
      time: new Date()
    };

    const chat: ChatSession = {
      id: Date.now(),
      title: 'AI Assistant',
      messages: [welcomeMessage]
    };

    this.chats = [chat];

    this.activeChatId = chat.id;
    this.messages = chat.messages;

    this.saveLocalChats();
  }

  get activeChat(): ChatSession | undefined {
    return this.chats.find(
      chat => chat.id === this.activeChatId
    );
  }

  get filteredChats(): ChatSession[] {
    const search = this.chatSearch.trim().toLowerCase();

    if (!search) {
      return this.chats;
    }

    return this.chats.filter(chat =>
      chat.title.toLowerCase().includes(search) ||
      chat.messages.some(item =>
        item.content.toLowerCase().includes(search) ||
        item.attachment?.name.toLowerCase().includes(search)
      )
    );
  }

  get visibleMessages(): ChatMessage[] {
    const search = this.messageSearch.trim().toLowerCase();

    if (!search) {
      return this.messages;
    }

    return this.messages.filter(item =>
      item.content.toLowerCase().includes(search) ||
      item.attachment?.name.toLowerCase().includes(search)
    );
  }

  get profileInitials(): string {
    return this.profile.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('') || 'U';
  }

  // ========================================
  // LOCAL CHAT STORAGE
  // ========================================

  private loadLocalChats(): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      const saved = localStorage.getItem('nrb_ai_chats');

      if (!saved) {
        this.chats = [];
        return;
      }

      const parsed = JSON.parse(saved);

      if (!Array.isArray(parsed)) {
        this.chats = [];
        return;
      }

      this.chats = parsed.map((chat: any) => ({
        ...chat,
        messages: Array.isArray(chat.messages)
          ? chat.messages.map((item: any) => ({
              ...item,
              time: new Date(item.time)
            }))
          : []
      }));

      const savedActiveId = Number(
        localStorage.getItem('nrb_ai_active_chat')
      );

      if (
        this.chats.some(
          chat => chat.id === savedActiveId
        )
      ) {
        this.activeChatId = savedActiveId;
      } else if (this.chats.length > 0) {
        this.activeChatId = this.chats[0].id;
      }

    } catch (error) {
      console.error('Chat history load failed:', error);

      this.chats = [];
    }
  }

  private saveLocalChats(): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      localStorage.setItem(
        'nrb_ai_chats',
        JSON.stringify(this.chats)
      );

      localStorage.setItem(
        'nrb_ai_active_chat',
        String(this.activeChatId)
      );

    } catch (error) {
      console.error('Chat history save failed:', error);

      this.error =
        'Unable to save chat history in this browser.';
    }
  }

  // ========================================
  // AI CONNECTION
  // ========================================

  checkConnection(): void {
    if (!this.isBrowser || !this.isAuthenticated) {
      return;
    }

    this.aiService.getStatus().subscribe({

      next: result => {
        this.connected = result.connected;
        this.model = result.model;
      },

      error: error => {
        this.connected = false;

        console.error(
          'AI connection error:',
          error
        );
      }

    });
  }

  refreshAI(): void {
    this.showMenu = false;
    this.checkConnection();
  }

  // ========================================
  // NEW CHAT
  // ========================================

  newChat(): void {
    if (!this.isAuthenticated) {
      return;
    }

    const id = Date.now();

    const chat: ChatSession = {
      id,
      title: 'New Chat',
      messages: [{
        role: 'assistant',
        content:
          'Hello! I am your NRB AI Assistant. How can I help you?',
        time: new Date()
      }]
    };

    this.chats = [
      chat,
      ...this.chats
    ];

    this.activeChatId = id;
    this.messages = chat.messages;

    this.chatSearch = '';
    this.messageSearch = '';
    this.error = '';
    this.showMenu = false;

    this.saveLocalChats();
  }

  // ========================================
  // SELECT CHAT
  // ========================================

  selectChat(id: number): void {
    const chat = this.chats.find(
      item => item.id === id
    );

    if (!chat) {
      return;
    }

    this.activeChatId = id;
    this.messages = chat.messages;

    this.messageSearch = '';
    this.error = '';

    this.saveLocalChats();
  }

  // ========================================
  // DELETE CHAT
  // ========================================

  deleteChat(chatId: number): void {
    if (!this.isBrowser) {
      return;
    }

    const confirmed = window.confirm(
      'Are you sure you want to delete this conversation?'
    );

    if (!confirmed) {
      return;
    }

    this.chats = this.chats.filter(
      chat => chat.id !== chatId
    );

    if (this.activeChatId === chatId) {
      if (this.chats.length > 0) {
        this.activeChatId = this.chats[0].id;
        this.messages = this.chats[0].messages;
      } else {
        this.createWelcomeChat();
      }
    }

    this.saveLocalChats();
  }

  // ========================================
  // SEND MESSAGE
  // ========================================

  sendMessage(): void {
    const prompt = this.message.trim();
    const file = this.selectedFile;
    const active = this.activeChat;

    if (
      (!prompt && !file) ||
      this.loading ||
      this.uploading ||
      !active
    ) {
      return;
    }

    const targetChat = active;

    this.error = '';
    this.message = '';

    if (file) {
      this.uploading = true;

      this.aiService.uploadFile(file)
        .pipe(
          finalize(() => {
            this.uploading = false;
          })
        )
        .subscribe({

          next: result => {
            if (!result.success || !result.attachment) {
              this.error = 'File upload failed.';
              return;
            }

            this.addUserMessage(
              targetChat,
              prompt,
              this.toChatAttachment(result)
            );

            this.clearAttachment();

            if (prompt) {
              this.requestAI(prompt, targetChat);
            }
          },

          error: error => {
            console.error('Upload error:', error);

            this.error =
              error.error?.message ||
              'Unable to upload attachment.';
          }

        });

      return;
    }

    this.addUserMessage(targetChat, prompt);

    this.requestAI(prompt, targetChat);
  }

  private addUserMessage(
    chat: ChatSession,
    content: string,
    attachment?: ChatAttachment
  ): void {
    const newMessage: ChatMessage = {
      role: 'user',
      content,
      time: new Date(),
      attachment
    };

    chat.messages = [
      ...chat.messages,
      newMessage
    ];

    if (chat.id === this.activeChatId) {
      this.messages = chat.messages;
    }

    if (chat.title === 'New Chat') {
      const title =
        content || attachment?.name || 'Attachment';

      chat.title = title.length > 28
        ? title.substring(0, 28) + '...'
        : title;
    }

    this.saveLocalChats();
  }

  // ========================================
  // AI RESPONSE
  // ========================================

  private requestAI(
    prompt: string,
    chat: ChatSession
  ): void {
    this.loading = true;

    this.aiService.sendMessage(prompt)
      .pipe(
        finalize(() => {
          this.loading = false;
        })
      )
      .subscribe({

        next: result => {
          this.aiResponse = result;

          if (result?.success && result?.answer) {
            chat.messages = [
              ...chat.messages,
              {
                role: 'assistant',
                content: result.answer,
                time: new Date(
                  result.timestamp || Date.now()
                )
              }
            ];

            if (chat.id === this.activeChatId) {
              this.messages = chat.messages;
            }

            this.saveLocalChats();
          } else {
            this.error = 'AI returned an empty response.';
          }
        },

        error: error => {
          console.error('AI API error:', error);

          this.error =
            error.error?.message ||
            error.error?.error ||
            'Unable to get AI response.';
        }

      });
  }

  private toChatAttachment(
    result: UploadResponse
  ): ChatAttachment {
    return {
      name: result.attachment.originalName,
      url: result.attachment.absoluteUrl,
      mimeType: result.attachment.mimeType,
      size: result.attachment.size
    };
  }

  // ========================================
  // FILE ATTACHMENTS
  // ========================================

  openAttachment(input: HTMLInputElement): void {
    if (!this.isBrowser) {
      return;
    }

    input.click();
  }

  onFileSelected(event: Event): void {
    if (!this.isBrowser) {
      return;
    }

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf'
    ];

    if (!allowedTypes.includes(file.type)) {
      this.error =
        'Only JPG, PNG, GIF, WEBP and PDF files are supported.';

      input.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.error = 'Maximum file size is 10 MB.';

      input.value = '';
      return;
    }

    this.releasePreview();

    this.selectedFile = file;
    this.selectedFileName = file.name;

    this.selectedFileIsImage =
      file.type.startsWith('image/');

    this.error = '';

    if (this.selectedFileIsImage) {
      this.objectUrl = URL.createObjectURL(file);
      this.selectedFilePreview = this.objectUrl;
    } else {
      this.selectedFilePreview = '';
    }
  }

  clearAttachment(): void {
    this.selectedFile = null;
    this.selectedFileName = '';
    this.selectedFilePreview = '';
    this.selectedFileIsImage = false;

    this.releasePreview();
  }

  private releasePreview(): void {
    if (!this.isBrowser) {
      return;
    }

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = '';
    }
  }

  formatFileSize(size: number): string {
    if (size < 1024) {
      return `${size} B`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(1)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  // ========================================
  // ACCOUNT DETAILS
  // ========================================

  openProfile(): void {
    this.showProfile = true;
    this.showMenu = false;
  }

  closeProfile(): void {
    this.showProfile = false;
  }

  // ========================================
  // MENUS AND SEARCH
  // ========================================

  toggleMenu(): void {
    this.showMenu = !this.showMenu;
  }

  toggleMessageSearch(): void {
    this.showMessageSearch = !this.showMessageSearch;

    this.messageSearch = '';
    this.showMenu = false;
  }

  // ========================================
  // LOGIN
  // ========================================

  login(): void {
    if (!this.isBrowser || this.authLoading) {
      return;
    }

    if (
      !this.loginIdentifier.trim() ||
      !this.loginPassword
    ) {
      this.authError =
        'Enter your username/email and password.';

      return;
    }

    this.authLoading = true;
    this.authError = '';

    this.authService.login(
      this.loginIdentifier.trim(),
      this.loginPassword
    ).subscribe({

      next: result => {
        this.authLoading = false;

        if (
          !result.success ||
          !result.token ||
          !result.user
        ) {
          this.authError =
            'Invalid login response from server.';

          return;
        }

        this.authService.saveSession(result);

        this.openDashboard(result.user);

        this.loginPassword = '';
      },

      error: error => {
        this.authLoading = false;

        this.authError =
          error.error?.message ||
          'Login failed. Please try again.';
      }

    });
  }

  // ========================================
  // REGISTER
  // ========================================

  register(): void {
    if (!this.isBrowser || this.authLoading) {
      return;
    }

    if (
      !this.registerFullName.trim() ||
      !this.registerUsername.trim() ||
      !this.registerEmail.trim() ||
      !this.registerPassword
    ) {
      this.authError =
        'Please complete all registration fields.';

      return;
    }

    if (this.registerPassword.length < 10) {
      this.authError =
        'Password must contain at least 10 characters.';

      return;
    }

    this.authLoading = true;
    this.authError = '';

    this.authService.register(
      this.registerFullName.trim(),
      this.registerUsername.trim(),
      this.registerEmail.trim(),
      this.registerPassword
    ).subscribe({

      next: result => {
        this.authLoading = false;

        if (
          !result.success ||
          !result.token ||
          !result.user
        ) {
          this.authError =
            'Invalid registration response from server.';

          return;
        }

        this.authService.saveSession(result);

        this.openDashboard(result.user);

        this.registerPassword = '';
      },

      error: error => {
        this.authLoading = false;

        this.authError =
          error.error?.message ||
          'Registration failed.';
      }

    });
  }

  // ========================================
  // AUTH SCREEN SWITCHING
  // ========================================

  showLogin(): void {
    this.isRegister = false;
    this.authError = '';
    this.showPassword = false;
  }

  showRegister(): void {
    this.isRegister = true;
    this.authError = '';
    this.showPassword = false;
  }

  // ========================================
  // LOGOUT
  // ========================================

  logout(): void {
    if (!this.isBrowser) {
      return;
    }

    const confirmed = window.confirm(
      'Are you sure you want to logout?'
    );

    if (!confirmed) {
      return;
    }

    this.authService.clearSession();

    this.authUser = null;
    this.isAuthenticated = false;
    this.authChecking = false;

    this.isRegister = false;

    this.showMenu = false;
    this.showProfile = false;
    this.showMessageSearch = false;

    this.loginIdentifier = '';
    this.loginPassword = '';

    this.registerFullName = '';
    this.registerUsername = '';
    this.registerEmail = '';
    this.registerPassword = '';

    this.authError = '';
    this.error = '';

    this.connected = false;

    this.clearAttachment();
  }
  
}
