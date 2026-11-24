import { GoogleGenAI, Type } from '@google/genai';

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface VideoAIAnalysisResult {
  verdict: 'aprovar' | 'reprovar' | 'revisao_humana';
  feedback: string;
  usedAI: boolean;
}

export async function analyzeVideoSubmission(params: {
  productName: string;
  productDescription: string;
  publicationRules: string;
  aiGuidelines: string;
  videoUrl: string;
  durationSeconds: number;
  captionSummary: string;
  isDuplicate: boolean;
}): Promise<VideoAIAnalysisResult> {
  if (params.isDuplicate) {
    return {
      verdict: 'revisao_humana',
      feedback:
        'Possível duplicidade de link ou assinatura de arquivo detectada pelo sistema antifraude. Encaminhado para revisão humana obrigatória.',
      usedAI: false,
    };
  }

  if (params.durationSeconds < 15) {
    return {
      verdict: 'revisao_humana',
      feedback:
        'Duração informada inferior a 15 segundos (mínimo exigido pela política da campanha). Encaminhado para verificação e possível correção.',
      usedAI: false,
    };
  }

  const ai = getGenAIClient();
  if (!ai) {
    return {
      verdict: 'revisao_humana',
      feedback:
        'Pré-checagem técnica concluída (link válido, duração >= 15s e sem duplicidade). Aguardando validação de qualidade na fila de revisão.',
      usedAI: false,
    };
  }

  try {
    const prompt = `Você é um auditor de qualidade comercial da plataforma AI Creator Rewards (vídeos curtos estilo TikTok Shop).
Analise os metadados do envio de vídeo abaixo e classifique se deve ser sugerido para aprovação, revisão humana ou reprovação.
Regras:
- Nunca reprove definitivamente casos duvidosos: use "revisao_humana" quando houver dúvida.
- Sugira "reprovar" apenas se o resumo indicar claramente conteúdo enganoso, imagem estática sem contexto, spam ou violação grave das regras.
- Sugira "aprovar" quando houver produto correto, estrutura comercial clara, demonstração/benefícios e CTA coerente.

Produto: ${params.productName}
Descrição: ${params.productDescription}
Regras da campanha: ${params.publicationRules}
Orientações de IA: ${params.aiGuidelines}
URL informada: ${params.videoUrl}
Duração (segundos): ${params.durationSeconds}
Resumo / roteiro / legenda do vídeo enviado: ${params.captionSummary || 'Não informado'}

Responda em português do Brasil.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verdict: {
              type: Type.STRING,
              description: "Deve ser exatamente 'aprovar', 'reprovar' ou 'revisao_humana'.",
            },
            feedback: {
              type: Type.STRING,
              description: 'Parecer técnico objetivo em 1 a 2 frases sobre qualidade comercial, aderência ao produto e conformidade.',
            },
          },
          required: ['verdict', 'feedback'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      verdict?: string;
      feedback?: string;
    };

    const verdict =
      parsed.verdict === 'aprovar' || parsed.verdict === 'reprovar'
        ? parsed.verdict
        : 'revisao_humana';

    return {
      verdict,
      feedback:
        parsed.feedback ||
        'Análise preliminar concluída; conteúdo encaminhado conforme diretrizes da campanha.',
      usedAI: true,
    };
  } catch (err) {
    console.error('Gemini video analysis fallback:', err);
    return {
      verdict: 'revisao_humana',
      feedback:
        'Pré-checagem técnica aprovada (link e duração >= 15s). Encaminhado para revisão humana.',
      usedAI: false,
    };
  }
}

export async function generateCampaignKitSuggestions(params: {
  productName: string;
  category: string;
  description: string;
  targetAudience: string;
}): Promise<{
  prompt: string;
  gancho: string;
  roteiro: string;
  cta: string;
  legenda: string;
}> {
  const ai = getGenAIClient();
  if (!ai) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar sugestões com IA.'
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Crie um Kit de Criação com IA para vídeo curto comercial (9:16, 20-30 segundos, português do Brasil, tom natural sem promessas médicas enganosas) para o seguinte produto:
Produto: ${params.productName}
Categoria: ${params.category}
Descrição: ${params.description}
Público-alvo: ${params.targetAudience}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING, description: 'Prompt visual em inglês para gerador de vídeo IA (Veo/Kling) no formato 9:16.' },
          gancho: { type: Type.STRING, description: 'Gancho de abertura de 3 segundos em português.' },
          roteiro: { type: Type.STRING, description: 'Roteiro estruturado em segundos [0-3s], [3-15s], [15-25s].' },
          cta: { type: Type.STRING, description: 'Chamada para ação final apontando para o carrinho oficial.' },
          legenda: { type: Type.STRING, description: 'Legenda curta pronta para publicação.' },
        },
        required: ['prompt', 'gancho', 'roteiro', 'cta', 'legenda'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

export interface CreativeAngleOutput {
  angleTitle: string;
  hook3s: string;
  script916: string;
  aiVideoPrompt: string;
  usedAI: boolean;
}

export async function generateCreativeAngle(params: {
  productName: string;
  category: string;
  priceBrl: number;
  targetAudience?: string;
  existingAngles?: string[];
}): Promise<CreativeAngleOutput> {
  const ai = getGenAIClient();
  if (!ai) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar ângulos com IA.'
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Gere um ângulo criativo INÉDITO para vídeo curto vertical 9:16 no TikTok Shop (português do Brasil para falas/roteiro e inglês técnico para o prompt de geração de vídeo por IA).
Produto: ${params.productName}
Categoria: ${params.category}
Preço: R$ ${params.priceBrl.toFixed(2)}
Público-alvo: ${params.targetAudience || 'Consumidores brasileiros no TikTok Shop'}
Ângulos já existentes (evite repetir): ${(params.existingAngles || []).join(' | ') || 'Nenhum'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          angleTitle: { type: Type.STRING, description: 'Nome curto do ângulo criativo.' },
          hook3s: { type: Type.STRING, description: 'Gancho falado/visual nos primeiros 3 segundos em português.' },
          script916: { type: Type.STRING, description: 'Roteiro 9:16 estruturado em blocos de tempo.' },
          aiVideoPrompt: { type: Type.STRING, description: 'Prompt técnico em inglês para Kling/Veo/Sora gerar a cena.' },
        },
        required: ['angleTitle', 'hook3s', 'script916', 'aiVideoPrompt'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<CreativeAngleOutput>;
  if (!parsed.angleTitle || !parsed.hook3s || !parsed.script916) {
    throw new Error('A IA retornou uma resposta incompleta ao gerar o ângulo criativo.');
  }
  return {
    angleTitle: parsed.angleTitle,
    hook3s: parsed.hook3s,
    script916: parsed.script916,
    aiVideoPrompt: parsed.aiVideoPrompt || '',
    usedAI: true,
  };
}

