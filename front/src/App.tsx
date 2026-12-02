import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { AppLayout } from "@/components/layout/AppLayout"
import { HomePage } from "@/pages/HomePage"
import { ModulePlaceholderPage } from "@/pages/ModulePlaceholderPage"

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route
            path="panorama"
            element={
              <ModulePlaceholderPage
                eyebrow="Módulo Analítico · Em Integração"
                title="Panorama & Evolução Temporal (2013–2023)"
                description="Painel histórico da parcela do crédito rural contratada em municípios com desmatamento recente na Amazônia Legal."
                plannedFeatures={[
                  "Série anual 2013–2023 em valores reais (IPCA) e número de contratos",
                  "Marcos regulatórios anotados (CAR 2019, Res. BCB 140/2021, Res. CMN 5.081/2023)",
                  "Comparativo por UF e fluxo anual de corte raso PRODES/INPE",
                ]}
              />
            }
          />
          <Route
            path="mapa"
            element={
              <ModulePlaceholderPage
                eyebrow="Hub Geoespacial · Em Integração"
                title="Mapa Interativo & Seleção Espacial"
                description="Exploração territorial interativa com seleção livre de municípios ou regiões diretamente sobre o mapa da Amazônia Legal."
                plannedFeatures={[
                  "Camadas coropléticas municipais (volume exposto, % exposto e taxa PRODES)",
                  "Seleção espacial de área pelo usuário com recálculo imediato de indicadores",
                  "Curva de concentração territorial (Pareto) e ranking dos municípios críticos",
                ]}
              />
            }
          />
          <Route
            path="perfil-credito"
            element={
              <ModulePlaceholderPage
                eyebrow="Dimensões & Auditoria · Em Integração"
                title="Perfil do Crédito & Cobertura SICOR × MDCR"
                description="Desagregação do crédito rural exposto por finalidade, porte do produtor e tipo de instituição financeira, com auditoria de cobertura do SNCR."
                plannedFeatures={[
                  "Abertura por finalidade (custeio, investimento, comercialização, industrialização)",
                  "Abertura por porte (Pronaf, Pronamp, Grandes/Demais) e tipo de banco",
                  "Auditoria SICOR localizado vs. MDCR total (visibilidade sobre recursos livres/LCAs)",
                ]}
              />
            }
          />
          <Route
            path="sensibilidade-cpi"
            element={
              <ModulePlaceholderPage
                eyebrow="Rigor Metodológico · Em Integração"
                title="Sensibilidade & Confronto com a CPI/PUC-Rio"
                description="Análise de sensibilidade entre definições alternativas de desmatamento recente e reconciliação quantitativa com a referência de 36% da CPI."
                plannedFeatures={[
                  "Comparação simultânea: limiar absoluto (km²), relativo (% área) e janela 1 vs. 3 anos",
                  "Recorte comparável 2020–2023 frente aos 36% (imóvel 2009–2023), 17% (2020–2023) e 7% (gleba)",
                  "Tabela de decomposição das 5 diferenças estruturais entre abordagens",
                ]}
              />
            }
          />
          <Route
            path="guia"
            element={
              <ModulePlaceholderPage
                eyebrow="Publicação · Guia da Plataforma"
                title="Guia Metodológico e de Navegação da PICD"
                description="Documentação interativa de apoio ao usuário com explicação das bases, siglas, calendários, regras de exposição e leitura dos painéis."
                plannedFeatures={[
                  "Roteiro passo a passo de uso dos módulos e da seleção espacial",
                  "Glossário completo de siglas (SICOR, MDCR, PRODES, CAR, ASV, PRSAC, CMN)",
                  "Dicionário de dados completo da base analítica e link para download em PDF",
                ]}
              />
            }
          />
          <Route
            path="fact-sheet"
            element={
              <ModulePlaceholderPage
                eyebrow="Publicação · Síntese Executiva"
                title="Fact Sheet: Crédito Rural e Desmatamento na Amazônia Legal"
                description="Síntese executiva em 2 páginas com os principais achados empíricos, confronto com a CPI e seção rigorosa de limitações."
                plannedFeatures={[
                  "Resumo executivo dos indicadores consolidados (2013–2023)",
                  "Principais heterogeneidades por finalidade, porte e instituição financeira",
                  "Versão para visualização online e exportação oficial em PDF",
                ]}
              />
            }
          />
          <Route
            path="metodologia"
            element={
              <ModulePlaceholderPage
                eyebrow="Governança de Dados · Em Integração"
                title="Metodologia, Pipeline & Limitações"
                description="Documentação auditável da arquitetura de dados abertos, decisões de engenharia e limites de inferência da análise municipal."
                plannedFeatures={[
                  "Diagrama do pipeline automatizado (extração → limpeza → validação → publicação)",
                  "Registro de decisões de dados (Ano PRODES, IPCA, deduplicação SICOR)",
                  "Limitações à luz da literatura (Assunção et al., Ruggiero et al., Faria et al., CPI)",
                ]}
              />
            }
          />
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
