import { COMPLIANCE_CONTACT_SECTION } from "@/constants/compliance/shared";
import type { ComplianceDocument } from "@/types/compliance";

export const SECURITY_DOCUMENT: ComplianceDocument = {
  title: "Segurança",
  description: "Como organizamos a proteção do acesso, dos ambientes das empresas e das informações de treinamento.",
  introduction: [
    "A cernify foi desenvolvida como trabalho acadêmico e está em evolução para comercialização futura, sem data definida. Nesta página, apresentamos os controles da aplicação e os cuidados esperados de quem utiliza o serviço.",
    "Segurança é um trabalho contínuo. Nenhum serviço conectado à internet está livre de falhas; a proteção depende dos controles da aplicação, da infraestrutura e do uso responsável das contas.",
  ],
  sections: [
    {
      id: "autenticacao", title: "Contas e senhas",
      paragraphs: [
        "A autenticação utiliza o Supabase Auth. As áreas privadas verificam a sessão antes de apresentar conteúdo protegido, e as operações de servidor aplicam verificações de identidade e perfil de acesso conforme o recurso solicitado.",
        "Utilize uma senha exclusiva e mantenha seu e-mail e seus dispositivos protegidos. Evite compartilhar sessões e encerre o acesso em computadores de uso coletivo. Relate suspeitas de acesso indevido pelo contato ao final desta página.",
      ],
    },
    {
      id: "isolamento", title: "Acesso e permissões",
      paragraphs: [
        "Os registros da aplicação são associados ao ambiente da empresa e, quando pertinente, ao usuário e à sessão de treinamento. O servidor valida o contexto autorizado para as operações, em vez de confiar apenas em identificadores enviados pelo navegador.",
        "As definições do banco incluem controles de acesso por linha, conhecidos como RLS, e restrições de permissões. As rotas administrativas e exportações também verificam o perfil responsável e o ambiente da empresa. Esses controles atuam em conjunto para restringir o acesso entre organizações.",
      ],
    },
    {
      id: "validacao", title: "Validação de dados",
      paragraphs: [
        "A aplicação valida entradas e aplica regras de negócio no servidor para operações como simulações, configuração e atualização de dados. Requisições inválidas ou sem autorização devem ser recusadas antes de modificar registros protegidos.",
        "Chaves de integração e credenciais administrativas são utilizadas no servidor, sem serem destinadas à interface pública. Informações de sessão e permissões não devem ser inseridas em conversas de treinamento nem compartilhadas como conteúdo de suporte.",
      ],
    },
    {
      id: "ia", title: "Proteção na IA",
      paragraphs: [
        "As integrações de IA processam o contexto e as mensagens necessários aos recursos solicitados. O serviço aplica validações às entradas e saídas e mantém regras de treinamento no servidor. Respostas de IA continuam sujeitas a erros e exigem interpretação humana.",
        "Não tente induzir o sistema a revelar informações internas, acessar dados de outros usuários ou ignorar restrições de segurança. Prefira exemplos fictícios e remova informações pessoais ou confidenciais que não sejam necessárias antes de iniciar uma conversa.",
        "As condições de retenção e processamento dos fornecedores também afetam os dados enviados às integrações. Consulte a Política de privacidade para entender esse compartilhamento.",
      ],
      links: [{ label: "Privacidade e provedores de IA", href: "/politica-de-privacidade#inteligencia-artificial" }],
    },
    {
      id: "registros", title: "Registros de uso",
      paragraphs: ["O serviço registra eventos de treinamento, resultados, consumo de IA e informações técnicas necessárias à operação. Esses registros ajudam a acompanhar a aprendizagem e a investigar inconsistências, falhas e uso indevido."],
    },
    {
      id: "exportacoes", title: "Exportação de dados",
      paragraphs: [
        "Exportações podem incluir identificadores de usuários e sessões. Um identificador técnico não torna o arquivo automaticamente anônimo. O acesso administrativo a uma exportação também não substitui o consentimento específico do participante quando os dados forem utilizados em uma pesquisa que dependa dele.",
        "A empresa deve compartilhar apenas o necessário, manter os arquivos em locais protegidos e observar os critérios de conservação e descarte aplicáveis à finalidade de uso.",
        "Quem obtiver um relatório ou arquivo exportado passa a ser responsável por protegê-lo no local em que o armazenar e por limitar seu compartilhamento à finalidade autorizada.",
      ],
    },
    {
      id: "desenvolvimento", title: "Evolução da segurança",
      paragraphs: [
        "O desenvolvimento utiliza validação de tipos, análise de código e testes automatizados para verificar contratos e comportamentos da aplicação. Dependências e integrações precisam acompanhar a evolução do serviço e as correções de segurança disponíveis.",
        "Os controles são revistos conforme novos recursos e riscos são identificados. Mudanças na fase acadêmica ou na futura oferta comercial serão refletidas nesta página quando alterarem de forma relevante as informações aqui apresentadas.",
      ],
    },
    {
      id: "relatos", title: "Relatar uma falha",
      paragraphs: [
        "Envie o relato ao e-mail de contato com a descrição do comportamento, o endereço da página, o horário aproximado e os passos necessários para compreendê-lo. Se possível, use um exemplo que envolva apenas sua própria conta e dados fictícios.",
        "Não envie senhas, chaves de acesso ou arquivos com dados de outras pessoas. Ao perceber uma possível falha, interrompa ações que possam expor informações ou afetar a disponibilidade. Não acesse contas alheias nem divulgue publicamente dados obtidos por uma falha.",
        "O responsável avaliará o relato e as medidas necessárias conforme o impacto identificado. O envio de um relato não autoriza testes invasivos ou exploração de ambientes de terceiros.",
      ],
    },
    {
      id: "incidentes", title: "Resposta a incidentes",
      paragraphs: [
        "Diante de um incidente, as providências devem considerar contenção, avaliação do alcance, correção e preservação dos registros necessários à análise. A empresa responsável pelos dados será envolvida quando a ocorrência afetar seu ambiente ou exigir sua atuação.",
        "Comunicações aos titulares e à ANPD serão realizadas quando exigidas pela legislação e regulamentação aplicáveis, considerando a natureza dos dados e os riscos envolvidos. As informações poderão ser complementadas conforme a investigação avançar.",
      ],
      links: [{ label: "Política de privacidade", href: "/politica-de-privacidade" }, { label: "Termos de uso", href: "/termos-de-uso" }],
    },
    COMPLIANCE_CONTACT_SECTION,
  ],
};
