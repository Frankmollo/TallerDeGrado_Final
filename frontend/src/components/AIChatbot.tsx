import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faRobot,
  faPaperPlane,
  faSpinner,
  faTimes,
  faCommentDots,
  faMicrophone,
  faFileCode,
} from '@fortawesome/free-solid-svg-icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { API_URL, apiFetch } from '../config/api';
import { useAuth } from '../context/AuthContext';

interface AIChatbotProps {
  appId: number;
}

interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
  fuentes?: string[];
}

const QUICK_PROMPTS = [
  '¿Qué tecnologías y dependencias usa?',
  '¿Cómo se instala y ejecuta este proyecto?',
  '¿Qué arquitectura tiene el código fuente?',
  '¿Es adecuada para una PyME?',
];

interface SpeechRecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const AIChatbot: React.FC<AIChatbotProps> = ({ appId }) => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'bot',
      text: '¡Hola! Soy el asistente de IA. ¿Tienes alguna duda técnica sobre esta aplicación o su código?',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = '45px';
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(scrollHeight, 120)}px`;
    }
  }, [input]);

  useEffect(() => {
    const speechWindow = window as WindowWithSpeechRecognition;
    const SpeechRecognitionCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = false;
    recognition.lang = 'es-ES';
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;

    return () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
      recognitionRef.current = null;
    };
  }, []);

  const toggleListen = (e: React.MouseEvent) => {
    e.preventDefault();
    const recognition = recognitionRef.current;
    if (!recognition) {
      return;
    }
    if (isListening) {
      recognition.stop();
      setIsListening(false);
    } else {
      try {
        recognition.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const submitMessage = async (overrideText?: string) => {
    const userMessage = (overrideText ?? input).trim();
    if (!userMessage || loading) {
      return;
    }

    const historyPayload = messages
      .slice(1)
      .slice(-6)
      .map(msg => ({ role: msg.role, text: msg.text }));

    setMessages((prev) => [...prev, { role: 'user', text: userMessage }]);
    if (!overrideText) {
      setInput('');
    }
    setLoading(true);

    try {
      const res = await apiFetch(`${API_URL}/ai/chat/${appId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario_id: user?.id || 0,
          pregunta: userMessage,
          historial: historyPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const fuentes = Array.isArray(data.fuentes)
          ? (data.fuentes as unknown[]).filter((item): item is string => typeof item === 'string')
          : [];
        setMessages((prev) => [
          ...prev,
          { role: 'bot', text: data.respuesta, fuentes },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'bot', text: data.detail || 'Error: No pude conectar con la IA.' },
        ]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'bot', text: 'Error de conexión.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: 'var(--primary)',
          color: 'white',
          border: 'none',
          borderRadius: '50%',
          width: '60px',
          height: '60px',
          boxShadow: '0 10px 25px rgba(59, 130, 246, 0.4)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '24px',
          zIndex: 1000,
          transition: 'transform 0.2s',
        }}
      >
        <FontAwesomeIcon icon={faCommentDots} />
      </button>
    );
  }

  const isSubmitDisabled = loading || !input.trim();

  return (
    <div className="chatbot-panel">
      <div
        style={{
          background: 'var(--gradient)',
          padding: '16px',
          color: 'white',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
          <FontAwesomeIcon icon={faRobot} />
          Asistente de App (RAG)
        </div>
        <button
          onClick={() => setIsOpen(false)}
          style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}
        >
          <FontAwesomeIcon icon={faTimes} />
        </button>
      </div>

      <div
        style={{
          flex: 1,
          padding: '20px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          background: 'var(--bg-color)',
        }}
      >
        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '90%',
              padding: '12px 18px',
              borderRadius: '16px',
              background:
                m.role === 'user' ? 'linear-gradient(135deg, #8b5cf6, #3b82f6)' : 'var(--surface)',
              color: m.role === 'user' ? 'white' : 'var(--text-primary)',
              border: m.role === 'bot' ? '1px solid rgba(139,92,246,0.2)' : 'none',
              boxShadow: '0 4px 15px rgba(0,0,0,0.1)',
              fontSize: '0.95rem',
              lineHeight: 1.5,
              borderBottomRightRadius: m.role === 'user' ? '4px' : '16px',
              borderBottomLeftRadius: m.role === 'bot' ? '4px' : '16px',
            }}
          >
            {m.role === 'bot' && (
              <div
                style={{
                  marginBottom: '8px',
                  color: 'var(--accent)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <FontAwesomeIcon icon={faRobot} /> Asistente RAG
              </div>
            )}
            {m.role === 'bot' ? (
              <>
                <div className="markdown-reader" style={{ padding: 0 }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
                </div>
                {m.fuentes && m.fuentes.length > 0 && (
                  <div
                    style={{
                      marginTop: '10px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--border-color)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '6px',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      <FontAwesomeIcon icon={faFileCode} style={{ marginRight: '4px' }} />
                      Fuentes:
                    </span>
                    {m.fuentes.slice(0, 4).map((source) => (
                      <span key={source} className="tech-pill">
                        {source}
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              m.text
            )}
          </div>
        ))}
        {messages.length === 1 && !loading && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void submitMessage(prompt)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--surface)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.2s ease',
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
        {loading && (
          <div
            style={{ alignSelf: 'flex-start', color: 'var(--text-secondary)', fontSize: '0.9rem' }}
          >
            <FontAwesomeIcon icon={faSpinner} spin /> Pensando...
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          padding: '16px',
          borderTop: '1px solid rgba(139,92,246,0.2)',
          display: 'flex',
          gap: '10px',
          background: 'var(--surface)',
          alignItems: 'flex-end',
        }}
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitMessage();
            }
          }}
          placeholder="Escribe tu pregunta..."
          rows={1}
          style={{
            flex: 1,
            padding: '12px 16px',
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
            background: 'var(--bg-color)',
            color: 'var(--text-primary)',
            outline: 'none',
            fontSize: '0.95rem',
            resize: 'none',
            overflowY: 'auto',
            fontFamily: 'inherit',
            lineHeight: '1.4',
            height: '45px',
            maxHeight: '120px',
          }}
        />
        <button
          type="button"
          onClick={toggleListen}
          style={{
            background: isListening ? 'var(--danger)' : 'rgba(255, 255, 255, 0.05)',
            color: isListening ? 'white' : 'var(--text-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '50%',
            width: '45px',
            height: '45px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <FontAwesomeIcon icon={faMicrophone} className={isListening ? 'pulse-animation' : ''} />
        </button>
        <button
          type="submit"
          disabled={isSubmitDisabled}
          style={{
            background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)',
            color: 'white',
            border: 'none',
            borderRadius: '50%',
            width: '45px',
            height: '45px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: isSubmitDisabled ? 'not-allowed' : 'pointer',
            opacity: isSubmitDisabled ? 0.7 : 1,
            boxShadow: '0 4px 10px rgba(139,92,246,0.3)',
          }}
        >
          <FontAwesomeIcon icon={faPaperPlane} />
        </button>
      </form>
    </div>
  );
};

export default AIChatbot;
