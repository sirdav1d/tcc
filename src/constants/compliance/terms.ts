import { COMPLIANCE_CONTACT_SECTION } from "@/constants/compliance/shared";
import type { ComplianceDocument } from "@/types/compliance";

export const TERMS_DOCUMENT: ComplianceDocument = {
  title: "Termos de uso",
  description: "As condições para usar a cernify, praticar com sua equipe e acompanhar a evolução do treinamento.",
  introduction: [
    "A cernify é uma plataforma de treinamento comercial desenvolvida como trabalho acadêmico, com a intenção de se tornar um serviço comercial. Trata-se do mesmo produto em evolução. O acesso é gratuito nesta fase e não há data definida para o início da cobrança.",
    "Estes termos explicam a relação entre a cernify, as empresas que organizam os treinamentos e as pessoas que utilizam a plataforma. Leia também nossa Política de privacidade, Política de cookies e página de Segurança.",
  ],
  sections: [
    {
      id: "servico", title: "Sobre a cernify",
      paragraphs: [
        "A plataforma permite configurar o contexto comercial de uma empresa, realizar exercícios e conversas por texto com clientes simulados, praticar o registro de informações em um CRM de treino e acompanhar resultados de aprendizagem.",
        "As simulações não são atendimentos a clientes reais. Pontuações, níveis, feedbacks e indicadores têm finalidade de treinamento. A cernify não garante aumento de vendas, contratação, promoção profissional ou um resultado comercial específico.",
      ],
    },
    {
      id: "contas", title: "Contas e acesso",
      paragraphs: [
        "Forneça informações corretas e utilize apenas uma conta à qual você tenha acesso legítimo. Proteja sua senha, não compartilhe credenciais e informe o responsável pelo serviço se suspeitar de acesso indevido.",
        "Quem administra o ambiente de uma empresa deve ter autorização para representá-la, configurar seu contexto e organizar o treinamento da equipe. O perfil de cada pessoa determina os recursos e informações a que ela pode ter acesso.",
        "O serviço é voltado ao treinamento profissional e não é direcionado a crianças. A empresa deve observar as condições legais aplicáveis à participação de sua equipe e informar os participantes sobre o acompanhamento dos resultados.",
      ],
    },
    {
      id: "gratuidade", title: "Gratuidade e planos",
      paragraphs: [
        "A gratuidade corresponde à fase atual do projeto. Ela não representa uma oferta de acesso gratuito permanente nem a garantia de que todos os recursos continuarão disponíveis nas mesmas condições.",
        "Pretendemos comercializar a cernify futuramente, sem uma data prevista. Antes de qualquer contratação paga, serão apresentados os preços, recursos, limites, condições de cobrança e opções disponíveis para quem já utiliza o serviço.",
        "O uso durante a fase gratuita não autoriza cobrança automática ou retroativa. A adesão a um plano pago dependerá de contratação expressa. Mudanças que afetem o acesso existente serão comunicadas com antecedência, com orientações para continuidade ou encerramento.",
      ],
    },
    {
      id: "uso-responsavel", title: "Regras de uso",
      paragraphs: ["Use a cernify para treinar e acompanhar aprendizagem, respeitando a lei e os direitos de outras pessoas. Não é permitido:"],
      items: [
        "Acessar contas, dados ou ambientes de outras empresas sem autorização.",
        "Compartilhar credenciais, contornar controles de acesso ou tentar obter chaves e informações internas do serviço.",
        "Explorar falhas, automatizar abuso, sobrecarregar a plataforma ou manipular registros e resultados para fraudar avaliações.",
        "Inserir conteúdo ilícito, discriminatório, ofensivo ou que viole direitos autorais, segredos comerciais ou a privacidade de terceiros.",
        "Utilizar as simulações para enviar mensagens a clientes reais ou apresentar um cliente simulado como uma pessoa real.",
      ],
    },
    {
      id: "conteudo", title: "Conteúdo e autoria",
      paragraphs: [
        "A empresa e os usuários continuam responsáveis pelos dados e materiais que fornecem. Envie apenas o necessário para o treinamento e para o qual exista autorização ou fundamento legal adequado. Prefira situações fictícias ou informações previamente desidentificadas.",
        "Não insira senhas, documentos de identificação, dados financeiros de clientes, dados pessoais sensíveis ou informações confidenciais de terceiros nas conversas. O contexto e as mensagens podem ser processados por provedores externos de IA, conforme a Política de privacidade.",
        "Ao fornecer conteúdo, você permite seu processamento na medida necessária para disponibilizar os recursos solicitados, manter o histórico e apresentar os resultados autorizados. Essa permissão não transfere a propriedade do seu conteúdo à cernify.",
        "A marca, a interface e os materiais próprios da cernify pertencem aos seus respectivos titulares. O acesso concede uma permissão de uso dos recursos disponibilizados, nas condições destes termos, e não uma transferência de propriedade intelectual.",
        "Materiais e serviços de terceiros permanecem sujeitos às licenças e aos direitos de seus titulares. Não reproduza nem comercialize materiais protegidos da plataforma sem autorização ou fundamento legal.",
      ],
    },
    {
      id: "ia-e-avaliacao", title: "IA e treinamento",
      paragraphs: [
        "A cernify combina regras de treinamento com recursos de inteligência artificial. Respostas geradas por IA podem conter erros, imprecisões ou vieses e devem ser interpretadas no contexto de uma simulação. Recursos e limites de uso podem variar conforme a disponibilidade dos provedores.",
        "Os indicadores ajudam a identificar pontos de prática. Eles não substituem a avaliação humana nem devem ser usados isoladamente para decisões de contratação, remuneração, promoção ou desligamento. Cabe à empresa contextualizar os resultados e permitir que o participante esclareça possíveis inconsistências.",
      ],
    },
    {
      id: "pesquisa", title: "Pesquisa acadêmica",
      paragraphs: [
        "A origem acadêmica da cernify faz parte da história e do desenvolvimento do mesmo serviço que poderá ser comercializado. Isso não transforma automaticamente todos os usuários em participantes de uma pesquisa.",
        "Quando houver um estudo com dados pessoais, a participação será voluntária e dependerá de informações sobre aquele estudo e de consentimento específico do participante. O simples cadastro, uso gratuito ou aceite destes termos não substitui essa manifestação.",
        "Recusar participar ou retirar o consentimento de pesquisa não impede o uso da plataforma nas condições gerais disponíveis. A empresa não pode consentir em nome de cada integrante da equipe. As condições do estudo e de eventual retirada serão informadas antes da participação.",
      ],
    },
    {
      id: "disponibilidade", title: "Disponibilidade e acesso",
      paragraphs: [
        "A plataforma está em desenvolvimento e pode receber mudanças, correções e novos limites. Manutenções, falhas de conexão e indisponibilidade de serviços externos podem afetar temporariamente o acesso ou a geração de respostas.",
        "A fase gratuita não inclui uma garantia contratual de disponibilidade contínua ou prazo específico de atendimento. Isso não afasta as responsabilidades que a legislação atribuir ao responsável pelo serviço.",
        "O acesso pode ser restringido para proteger contas e dados, conter abuso, atender a uma obrigação legal ou tratar violações destes termos. Sempre que possível e compatível com a segurança, a pessoa ou empresa afetada será informada sobre o motivo e os meios de esclarecimento.",
        "Você pode solicitar o encerramento do acesso e informações sobre seus dados pelo contato indicado neste documento. O término do acesso não implica necessariamente a exclusão imediata de todos os registros: aplicam-se os critérios e direitos descritos na Política de privacidade.",
      ],
    },
    {
      id: "alteracoes", title: "Condições e alterações",
      paragraphs: [
        "Estes termos seguem a legislação brasileira. Nenhuma disposição pretende excluir direitos que não possam ser afastados por contrato.",
        "Atualizações serão identificadas pela data deste documento. Alterações relevantes nas condições de uso, especialmente sobre cobrança ou tratamento de dados, serão comunicadas de forma adequada. Uma mudança de finalidade que dependa de consentimento exigirá nova manifestação específica.",
      ],
      links: [{ label: "Política de privacidade", href: "/politica-de-privacidade" }, { label: "Política de cookies", href: "/politica-de-cookies" }, { label: "Segurança", href: "/seguranca" }],
    },
    COMPLIANCE_CONTACT_SECTION,
  ],
};
