import { COMPLIANCE_CONTACT_SECTION } from "@/constants/compliance/shared";
import type { ComplianceDocument } from "@/types/compliance";

export const COOKIES_DOCUMENT: ComplianceDocument = {
  title: "Política de cookies",
  description: "As tecnologias utilizadas para manter seu acesso à cernify e como controlá-las no navegador.",
  introduction: [
    "Esta política explica o uso de cookies no site e na plataforma cernify.",
    "Na aplicação atual, o uso identificado está relacionado à autenticação e à continuidade da sessão. Os dados das atividades de treinamento são explicados na Política de privacidade e não devem ser confundidos com rastreamento publicitário.",
  ],
  sections: [
    {
      id: "sobre-cookies", title: "O que são cookies",
      paragraphs: ["Cookies são pequenos registros que um site pode armazenar no navegador para reconhecer uma sessão e executar determinadas funções."],
    },
    {
      id: "necessarios", title: "Cookies de sessão",
      paragraphs: ["A autenticação utiliza cookies associados ao Supabase para identificar a sessão, validar o acesso às áreas privadas e permitir sua renovação durante o uso. Sem essas informações, a plataforma não consegue manter de forma adequada o acesso autenticado solicitado pelo usuário."],
    },
    {
      id: "sessao-e-permissoes", title: "Sessão e permissões",
      paragraphs: ["Esses cookies atendem à funcionalidade de acesso ao serviço. A informação de sessão não substitui as verificações de autorização feitas pela aplicação para cada ambiente e recurso."],
    },
    {
      id: "identificacao", title: "Prazo dos cookies",
      paragraphs: [
        "Os cookies de autenticação do Supabase costumam usar nomes com o prefixo sb- e a identificação do projeto, podendo ser divididos em partes. Na integração atual, o prazo padrão de armazenamento no navegador é de até 400 dias e pode ser renovado durante o uso. O vencimento efetivo pode ser consultado no navegador.",
        "Alguns registros são atualizados durante o uso e podem permanecer após o fechamento da aba. O prazo do cookie não garante, por si só, que uma sessão continue válida: expiração, encerramento e demais controles de autenticação também se aplicam.",
        "Você pode consultar os registros e seus vencimentos nas configurações de dados de sites ou nas ferramentas de desenvolvimento do seu navegador.",
      ],
    },
    {
      id: "publicidade", title: "Cookies opcionais",
      paragraphs: [
        "A versão atual da aplicação não inclui integrações de cookies publicitários ou de acompanhamento de visitantes para anúncios. Os eventos de aprendizagem e consumo de IA registrados pelo serviço não são uma autorização para acompanhar sua navegação em outros sites.",
        "Se forem adicionadas tecnologias não necessárias que dependam de consentimento, sua finalidade será informada e a escolha será solicitada antes da ativação. A futura comercialização do serviço não representa, por si só, autorização para novos rastreadores.",
      ],
    },
    {
      id: "controle", title: "Como gerenciar",
      paragraphs: ["O navegador permite consultar, apagar e bloquear dados de sites. Normalmente, essas opções ficam nas configurações de privacidade, segurança ou dados de navegação. As alterações devem ser feitas em cada navegador ou dispositivo que você utiliza."],
    },
    {
      id: "exclusao", title: "Efeitos da exclusão",
      paragraphs: [
        "Apagar ou bloquear cookies de autenticação pode encerrar seu acesso e impedir o uso das áreas privadas até uma nova autenticação. Excluir cookies não elimina automaticamente sua conta, seu histórico de treinamento ou dados armazenados no servidor.",
        "Para solicitar informações ou exercer direitos sobre esses dados, utilize o contato da Política de privacidade.",
      ],
    },
    {
      id: "servicos-externos", title: "Serviços externos",
      paragraphs: [
        "Links para páginas externas, como o perfil profissional do responsável e documentos de fornecedores, levam a serviços com suas próprias políticas. A política da cernify não controla os cookies instalados por esses sites quando você os visita.",
        "As informações necessárias ao funcionamento da autenticação podem ser tratadas pelo fornecedor desse serviço. O compartilhamento e as finalidades gerais são descritos na Política de privacidade.",
      ],
      links: [{ label: "Política de privacidade", href: "/politica-de-privacidade" }],
    },
    {
      id: "atualizacoes", title: "Mudanças na política",
      paragraphs: ["A política será revisada quando houver mudanças relevantes nas tecnologias utilizadas. A data no início do documento indica sua atualização. Dúvidas sobre registros encontrados no seu navegador podem ser encaminhadas ao responsável pelo serviço."],
      links: [{ label: "Guia de cookies e proteção de dados pessoais da ANPD", href: "https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_cookies_e_protecao_de_dados_pessoais" }],
    },
    COMPLIANCE_CONTACT_SECTION,
  ],
};
