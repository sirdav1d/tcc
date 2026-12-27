import { COMPLIANCE_CONTACT_SECTION } from "@/constants/compliance/shared";
import type { ComplianceDocument } from "@/types/compliance";

export const PRIVACY_DOCUMENT: ComplianceDocument = {
  title: "Política de privacidade",
  description: "Como tratamos os dados de quem configura, utiliza e acompanha os treinamentos da cernify.",
  introduction: [
    "Esta política descreve o tratamento de dados pessoais no site e na plataforma cernify. O serviço nasceu como trabalho acadêmico, está gratuito nesta fase e poderá ser comercializado futuramente, sem data definida. Sua evolução comercial não altera, por si só, as finalidades autorizadas para os seus dados.",
    "Tratamos os dados necessários à operação do treinamento, à segurança e ao atendimento dos usuários. O uso de dados pessoais em pesquisas acadêmicas depende de uma escolha voluntária e específica do participante, nas condições explicadas abaixo.",
  ],
  sections: [
    {
      id: "responsabilidades", title: "Responsáveis e bases",
      paragraphs: [
        "David Diniz dos Santos é o responsável pela cernify e pelo canal de atendimento desta política. Na operação direta do serviço, define o tratamento necessário ao relacionamento com os usuários, à segurança e ao funcionamento da plataforma.",
        "Quando uma empresa organiza o treinamento de sua equipe e define suas finalidades, ela também tem responsabilidades sobre o tratamento dos dados de seus profissionais. A cernify processa esses dados para prestar o serviço à empresa, conforme as finalidades e instruções aplicáveis. O papel de cada parte depende da atividade efetivamente realizada.",
        "Em um estudo acadêmico, o participante receberá a identificação do responsável pelo estudo e as condições específicas antes de decidir participar. A vinculação à empresa não substitui essa decisão individual.",
        "O fundamento é definido de acordo com cada finalidade e com a relação entre o titular, a empresa e a cernify. Podem ser aplicáveis a execução de contrato ou procedimentos solicitados pelo titular, o cumprimento de obrigação legal, o exercício regular de direitos e o legítimo interesse, quando compatível com os direitos e as expectativas das pessoas envolvidas.",
        "Quando a cernify atuar em nome de uma empresa, o tratamento seguirá as instruções e os fundamentos aplicáveis àquela atividade. O consentimento não será utilizado como uma autorização genérica para todas as operações.",
        "Para a pesquisa acadêmica opcional prevista nesta política, adotaremos consentimento específico, informado e demonstrável. A origem acadêmica do projeto não será tratada como dispensa automática de proteção dos dados.",
      ],
    },
    {
      id: "dados", title: "Dados coletados",
      paragraphs: ["Conforme os recursos utilizados, podemos tratar as seguintes categorias de dados:"],
      items: [
        "Cadastro e acesso: nome, e-mail, identificador de usuário, vínculo com a empresa, perfil de acesso e informações de sessão.",
        "Contexto do treinamento: informações sobre a empresa, produtos, público, dificuldades de venda e configurações fornecidas para personalizar as práticas.",
        "Atividades: mensagens de texto, histórico de simulações, respostas a exercícios, registros do CRM de treino, feedbacks, tentativas, níveis e progresso.",
        "Métricas de aprendizagem e operação: eventos de interação, resultados, datas, duração de atividades e registros de consumo de IA, incluindo modelo, provedor, tokens e estimativas técnicas de custo.",
        "Segurança e atendimento: registros técnicos de acesso e falhas disponíveis na infraestrutura, informações de sessão e conteúdo enviado ao solicitar suporte ou exercer um direito.",
      ],
    },
    {
      id: "finalidades", title: "Uso dos dados",
      paragraphs: ["As finalidades do tratamento incluem:"],
      items: [
        "Autenticar usuários, manter sessões e aplicar permissões de acesso.",
        "Configurar o contexto da empresa e disponibilizar exercícios e conversas simuladas.",
        "Registrar o histórico, avaliar evidências do treinamento e apresentar feedback e progresso.",
        "Disponibilizar à empresa informações sobre o treinamento de sua equipe, dentro dos recursos e permissões do serviço.",
        "Gerenciar limites de IA, diagnosticar falhas, prevenir abuso e proteger contas e dados.",
        "Atender solicitações, cumprir obrigações legais e exercer direitos.",
        "Realizar estudos acadêmicos quando houver consentimento específico para o estudo apresentado ao participante.",
      ],
    },
    {
      id: "gestores", title: "Acesso da empresa",
      paragraphs: [
        "O ambiente da empresa reúne informações de sua equipe e permite o acompanhamento de atividades e resultados de treinamento. Os recursos administrativos e as exportações disponíveis podem incluir registros vinculados a usuários, sessões e períodos de prática.",
        "A empresa deve informar sua equipe sobre as finalidades desse acompanhamento, limitar o acesso a pessoas autorizadas e proteger os relatórios que obtiver. Os indicadores devem ser contextualizados por pessoas responsáveis e não utilizados isoladamente para decisões profissionais que afetem o participante.",
        "O uso da plataforma não torna os resultados da equipe públicos nem autoriza o acesso por outras empresas. Solicitações relacionadas ao tratamento definido pela sua empresa podem exigir a participação dela no atendimento.",
      ],
    },
    {
      id: "inteligencia-artificial", title: "IA e compartilhamento",
      paragraphs: [
        "Quando os recursos de IA estão ativos, o contexto comercial, as mensagens, partes relevantes do histórico e instruções do exercício podem ser enviados a provedores externos para gerar as respostas e os feedbacks solicitados. A integração utiliza NVIDIA e pode utilizar Groq, Cloudflare Workers AI, OpenRouter e Vercel AI Gateway, além dos provedores de modelos acessados pelos dois últimos, conforme a configuração e a disponibilidade.",
        "Esses fornecedores possuem políticas próprias de tratamento, retenção e uso de dados. No OpenRouter e no Vercel AI Gateway, as condições também variam conforme o provedor do modelo e as configurações da conta, e alguns modelos gratuitos podem guardar as conversas ou usá-las para melhorar os próprios modelos. Não apresentamos uma garantia geral de ausência de retenção ou de uso para treinamento por todos os fornecedores.",
        "Use situações fictícias sempre que possível. Não envie dados pessoais sensíveis, credenciais, documentos de clientes ou segredos comerciais que não devam ser compartilhados para essa finalidade. A IA pode produzir imprecisões; o treinamento combina suas respostas com regras e validações da aplicação.",
        "Os dados podem ser tratados por fornecedores de autenticação, banco de dados, hospedagem e IA na medida necessária para disponibilizar o serviço. O Supabase é utilizado para autenticação e armazenamento dos dados da aplicação. Também podem ter acesso pessoas autorizadas a prestar suporte ou atender obrigações legais, dentro da necessidade de cada atividade.",
        "Parte desse processamento pode ocorrer fora do Brasil, conforme o fornecedor e a infraestrutura utilizada. Quando aplicável, a transferência deve observar as hipóteses e salvaguardas exigidas pela LGPD e pela regulamentação da ANPD. Para informações sobre um tratamento específico, entre em contato pelo canal desta política.",
        "Não utilizamos os registros de treinamento para vender listas de contatos ou oferecer publicidade comportamental. O compartilhamento para pesquisa seguirá as condições específicas informadas ao participante.",
      ],
      links: [{ label: "Tratamento de dados no Groq", href: "https://console.groq.com/docs/your-data" }, { label: "Tratamento de dados no Cloudflare Workers AI", href: "https://developers.cloudflare.com/workers-ai/platform/data-usage/" }, { label: "Políticas dos provedores no OpenRouter", href: "https://openrouter.ai/docs/guides/privacy/provider-logging" }, { label: "Tratamento de dados no Vercel AI Gateway", href: "https://vercel.com/docs/ai-gateway/faq" }],
    },
    {
      id: "pesquisa", title: "Pesquisa acadêmica",
      paragraphs: [
        "A cernify poderá apoiar estudos sobre treinamento comercial, aprendizagem e uso de IA. Antes de utilizar dados pessoais para um estudo, apresentaremos seu objetivo, responsáveis, dados necessários, forma de uso, destinatários, prazo de tratamento e condições de participação e retirada.",
        "A participação dependerá de uma manifestação específica do participante. Criar uma conta, integrar uma equipe, utilizar a fase gratuita ou aceitar os termos gerais não autoriza automaticamente o uso dos dados em pesquisas.",
        "Você poderá recusar ou retirar esse consentimento pelo canal de contato sem perder o acesso aos recursos gerais disponíveis. A retirada interromperá os usos futuros que dependam dessa autorização, observadas as regras legais e as condições informadas para o estudo. Ela não desfaz tratamentos anteriores regularmente realizados.",
        "Relatórios operacionais e arquivos de exportação podem conter identificadores técnicos. Eles não serão considerados anônimos apenas por não exibirem o nome da pessoa. A divulgação de resultados acadêmicos deverá preservar a identidade dos participantes, com agregação ou anonimização efetiva e os cuidados devidos ao contexto.",
      ],
    },
    {
      id: "retencao", title: "Prazo de retenção",
      paragraphs: [
        "Os dados de conta e treinamento são mantidos enquanto necessários para disponibilizar o histórico e acompanhar a aprendizagem durante a relação com o serviço. O encerramento do acesso ou uma solicitação de exclusão dá início à análise dos dados que podem ser eliminados e daqueles cuja conservação ainda seja necessária e legalmente permitida.",
        "Registros necessários ao cumprimento de obrigações legais, à segurança ou ao exercício regular de direitos poderão ser conservados pelo período aplicável à finalidade que justifica essa retenção. O acesso e o uso devem permanecer limitados a ela; a retenção não autoriza novas finalidades incompatíveis.",
        "Em pesquisas, o prazo e os critérios serão apresentados nas informações específicas do estudo. Resultados efetivamente anonimizados, que não permitam a identificação da pessoa, poderão integrar publicações e análises. Você pode solicitar esclarecimentos sobre a retenção de seus dados pelo contato desta política.",
      ],
    },
    {
      id: "direitos", title: "Seus direitos",
      paragraphs: [
        "Nos termos da LGPD e conforme a situação, você pode solicitar confirmação do tratamento, acesso, correção, informações sobre compartilhamento, portabilidade, anonimização, bloqueio ou eliminação de dados, além de revogar consentimento e se opor a tratamento realizado em desconformidade com a lei.",
        "Envie a solicitação ao e-mail de contato, indicando o direito que deseja exercer e a conta ou o vínculo com a empresa. Podemos pedir informações proporcionais para confirmar sua identidade e evitar que dados sejam entregues a outra pessoa. O atendimento dos direitos é gratuito e observará os prazos legais aplicáveis.",
        "Algumas solicitações dependem de análise de obrigação de conservação, direito de terceiros ou responsabilidade da empresa que organiza o treinamento. Nesses casos, informaremos o encaminhamento ou os fundamentos pertinentes. Você também pode recorrer à ANPD pelos canais oficiais.",
      ],
      links: [{ label: "Direitos dos titulares na ANPD", href: "https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados" }, { label: "Lei Geral de Proteção de Dados Pessoais", href: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm" }],
    },
    {
      id: "cuidados", title: "Proteção e atualizações",
      paragraphs: [
        "Aplicamos controles de autenticação, autorização e separação dos ambientes das empresas, descritos na página de Segurança. A proteção também depende do uso adequado das contas e das informações inseridas pelos participantes.",
        "A cernify não é direcionada a crianças e não solicita dados pessoais sensíveis para realizar o treinamento. Se identificar o envio indevido de dados dessa natureza ou de informações de terceiros, informe o contato desta política para avaliarmos as providências cabíveis.",
        "As tecnologias de sessão e as opções de controle pelo navegador estão descritas na Política de cookies. Métricas de aprendizagem registradas dentro da plataforma têm a finalidade de acompanhar o treinamento e não se confundem com cookies publicitários.",
        "Esta política poderá ser atualizada conforme a evolução do mesmo serviço, inclusive sua futura comercialização. Mudanças relevantes serão comunicadas de forma adequada. Novas finalidades que dependam de consentimento serão apresentadas para decisão específica, sem presumir autorização a partir do uso anterior.",
      ],
      links: [{ label: "Segurança da cernify", href: "/seguranca" }, { label: "Política de cookies", href: "/politica-de-cookies" }, { label: "Termos de uso", href: "/termos-de-uso" }],
    },
    COMPLIANCE_CONTACT_SECTION,
  ],
};
