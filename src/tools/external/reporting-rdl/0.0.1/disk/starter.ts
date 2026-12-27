/* The text of a new report definition, as Report Builder reads it: one with nothing on a page of A4, and one with a
   title, a chart and a table of a few example rows and a footer with the number of the page, so that a person sees at
   once how the parts belong together. */

/* what both end with, from the size of the page on: A4 with margins of 2 cm */
const END = `<PageHeight>29.7cm</PageHeight>
        <PageWidth>21cm</PageWidth>
        <LeftMargin>2cm</LeftMargin>
        <RightMargin>2cm</RightMargin>
        <TopMargin>2cm</TopMargin>
        <BottomMargin>2cm</BottomMargin>
        <Style />
      </Page>
    </ReportSection>
  </ReportSections>
  <rd:ReportUnitType>Cm</rd:ReportUnitType>
</Report>`;
/** A report with nothing on it, which the agent starts with and fills itself. */
export const newEmptyFile = (): string => `<?xml version="1.0" encoding="utf-8"?>
<Report xmlns="http://schemas.microsoft.com/sqlserver/reporting/2016/01/reportdefinition" xmlns:rd="http://schemas.microsoft.com/SQLServer/reporting/reportdesigner">
  <AutoRefresh>0</AutoRefresh>
  <ReportSections>
    <ReportSection>
      <Body>
        <Height>18cm</Height>
        <Style />
      </Body>
      <Width>17cm</Width>
      <Page>
        <PageFooter>
          <Height>1cm</Height>
          <PrintOnFirstPage>true</PrintOnFirstPage>
          <PrintOnLastPage>true</PrintOnLastPage>
        </PageFooter>
        ${END}
`;

const escaped = (words: string): string => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* how the cells of a row of the table look: the letters, and the line above or below them */
interface RowLook {
  readonly letters: readonly string[];
  readonly border: 'TopBorder' | 'BottomBorder';
  readonly colour: string;
  readonly width: string;
}
const BOLD = '<FontWeight>Bold</FontWeight>';
const HEADER: RowLook = {
  letters: [BOLD, '<Color>#1c2430</Color>'],
  border: 'BottomBorder',
  colour: '#1c2430',
  width: '1pt',
};
const DETAIL: RowLook = { letters: [], border: 'BottomBorder', colour: '#d5d9df', width: '0.25pt' };
const TOTAL: RowLook = { letters: [BOLD], border: 'TopBorder', colour: '#1c2430', width: '1pt' };
/* a cell of the table, on the indentation it has in the file */
const cell = (look: RowLook, name: string, value: string, align?: 'Right'): string => `<TablixCell>
                      <CellContents>
                        <Textbox Name="${name}">
                          <CanGrow>true</CanGrow>
                          <KeepTogether>true</KeepTogether>
                          <Paragraphs>
                            <Paragraph>
                              <TextRuns>
                                <TextRun>
                                  <Value>${value}</Value>
                                  <Style>
                                    ${['<FontSize>9pt</FontSize>', ...look.letters].join(`\n${' '.repeat(36)}`)}
                                  </Style>
                                </TextRun>
                              </TextRuns>
                              ${align ? `<Style>\n${' '.repeat(32)}<TextAlign>${align}</TextAlign>\n${' '.repeat(30)}</Style>` : '<Style/>'}
                            </Paragraph>
                          </Paragraphs>
                          <Style>
                            <${look.border}>
                              <Color>${look.colour}</Color>
                              <Style>Solid</Style>
                              <Width>${look.width}</Width>
                            </${look.border}>
                            <PaddingLeft>2pt</PaddingLeft>
                            <PaddingRight>2pt</PaddingRight>
                            <PaddingTop>2pt</PaddingTop>
                            <PaddingBottom>2pt</PaddingBottom>
                          </Style>
                        </Textbox>
                      </CellContents>
                    </TablixCell>`;
/** A report with an example of each part under a title, which a person starts with. */
export const newExampleFile = (name: string): string => `<?xml version="1.0" encoding="utf-8"?>
<Report xmlns="http://schemas.microsoft.com/sqlserver/reporting/2016/01/reportdefinition" xmlns:rd="http://schemas.microsoft.com/SQLServer/reporting/reportdesigner">
  <AutoRefresh>0</AutoRefresh>
  <DataSources>
    <DataSource Name="Rows">
      <ConnectionProperties>
        <DataProvider>XML</DataProvider>
        <ConnectString/>
      </ConnectionProperties>
    </DataSource>
  </DataSources>
  <DataSets>
    <DataSet Name="Example">
      <Query>
        <DataSourceName>Rows</DataSourceName>
        <CommandText>&lt;Query&gt;
  &lt;XmlData&gt;
    &lt;Rows&gt;
      &lt;Row Month=&quot;January&quot; Amount=&quot;120&quot; /&gt;
      &lt;Row Month=&quot;February&quot; Amount=&quot;135&quot; /&gt;
      &lt;Row Month=&quot;March&quot; Amount=&quot;162&quot; /&gt;
      &lt;Row Month=&quot;April&quot; Amount=&quot;149&quot; /&gt;
      &lt;Row Month=&quot;May&quot; Amount=&quot;178&quot; /&gt;
      &lt;Row Month=&quot;June&quot; Amount=&quot;191&quot; /&gt;
    &lt;/Rows&gt;
  &lt;/XmlData&gt;
  &lt;ElementPath&gt;Rows {}/Row {@Month(String), @Amount(Decimal)}&lt;/ElementPath&gt;
&lt;/Query&gt;</CommandText>
      </Query>
      <Fields>
        <Field Name="Month">
          <DataField>Month</DataField>
          <rd:TypeName>System.String</rd:TypeName>
        </Field>
        <Field Name="Amount">
          <DataField>Amount</DataField>
          <rd:TypeName>System.Decimal</rd:TypeName>
        </Field>
      </Fields>
    </DataSet>
  </DataSets>
  <ReportSections>
    <ReportSection>
      <Body>
        <ReportItems>
          <Textbox Name="Textbox1">
            <CanGrow>true</CanGrow>
            <KeepTogether>true</KeepTogether>
            <Paragraphs>
              <Paragraph>
                <TextRuns>
                  <TextRun>
                    <Value>${escaped(name)}</Value>
                    <Style>
                      <FontSize>20pt</FontSize>
                      <FontWeight>Bold</FontWeight>
                    </Style>
                  </TextRun>
                </TextRuns>
                <Style/>
              </Paragraph>
            </Paragraphs>
            <Top>0cm</Top>
            <Left>0cm</Left>
            <Height>1.2cm</Height>
            <Width>17cm</Width>
            <Style>
              <PaddingLeft>2pt</PaddingLeft>
              <PaddingRight>2pt</PaddingRight>
              <PaddingTop>2pt</PaddingTop>
              <PaddingBottom>2pt</PaddingBottom>
            </Style>
          </Textbox>
          <Chart Name="Chart1">
            <ChartCategoryHierarchy>
              <ChartMembers>
                <ChartMember>
                  <Group Name="Chart1_Category">
                    <GroupExpressions>
                      <GroupExpression>=Fields!Month.Value</GroupExpression>
                    </GroupExpressions>
                  </Group>
                  <Label>=Fields!Month.Value</Label>
                </ChartMember>
              </ChartMembers>
            </ChartCategoryHierarchy>
            <ChartSeriesHierarchy>
              <ChartMembers>
                <ChartMember>
                  <Label>Amount</Label>
                </ChartMember>
              </ChartMembers>
            </ChartSeriesHierarchy>
            <ChartData>
              <ChartSeriesCollection>
                <ChartSeries Name="Amount">
                  <ChartDataPoints>
                    <ChartDataPoint>
                      <ChartDataPointValues>
                        <Y>=Sum(Fields!Amount.Value)</Y>
                      </ChartDataPointValues>
                      <ChartDataLabel>
                        <Style>
                          <FontSize>8pt</FontSize>
                          <Color>#4a5160</Color>
                        </Style>
                      </ChartDataLabel>
                      <Style/>
                      <ChartMarker>
                        <Style/>
                      </ChartMarker>
                    </ChartDataPoint>
                  </ChartDataPoints>
                  <Type>Column</Type>
                  <Style/>
                  <ValueAxisName>Primary</ValueAxisName>
                  <CategoryAxisName>Primary</CategoryAxisName>
                </ChartSeries>
              </ChartSeriesCollection>
            </ChartData>
            <ChartAreas>
              <ChartArea Name="Default">
                <ChartCategoryAxes>
                  <ChartAxis Name="Primary">
                    <Style>
                      <FontSize>8pt</FontSize>
                      <Color>#4a5160</Color>
                    </Style>
                    <ChartAxisTitle>
                      <Caption/>
                      <Style>
                        <FontSize>8pt</FontSize>
                        <Color>#4a5160</Color>
                      </Style>
                    </ChartAxisTitle>
                    <ChartMajorGridLines>
                      <Enabled>False</Enabled>
                    </ChartMajorGridLines>
                    <ChartMajorTickMarks>
                      <Enabled>False</Enabled>
                    </ChartMajorTickMarks>
                  </ChartAxis>
                </ChartCategoryAxes>
                <ChartValueAxes>
                  <ChartAxis Name="Primary">
                    <Style>
                      <FontSize>8pt</FontSize>
                      <Color>#4a5160</Color>
                    </Style>
                    <ChartAxisTitle>
                      <Caption/>
                      <Style>
                        <FontSize>8pt</FontSize>
                        <Color>#4a5160</Color>
                      </Style>
                    </ChartAxisTitle>
                    <ChartMajorGridLines>
                      <Enabled>True</Enabled>
                      <Style>
                        <Border>
                          <Color>#e3e6ea</Color>
                        </Border>
                      </Style>
                    </ChartMajorGridLines>
                    <ChartMajorTickMarks>
                      <Enabled>False</Enabled>
                    </ChartMajorTickMarks>
                  </ChartAxis>
                </ChartValueAxes>
                <Style/>
              </ChartArea>
            </ChartAreas>
            <ChartLegends>
              <ChartLegend Name="Default">
                <Style>
                  <FontSize>8pt</FontSize>
                  <Color>#4a5160</Color>
                </Style>
                <Position>RightTop</Position>
                <Layout>Column</Layout>
                <Hidden>true</Hidden>
              </ChartLegend>
            </ChartLegends>
            <ChartTitles>
              <ChartTitle Name="Default">
                <Caption>Amount by month</Caption>
                <Style>
                  <FontSize>11pt</FontSize>
                  <FontWeight>Bold</FontWeight>
                  <TextAlign>Left</TextAlign>
                </Style>
                <Position>TopLeft</Position>
              </ChartTitle>
            </ChartTitles>
            <DataSetName>Example</DataSetName>
            <Top>1.6cm</Top>
            <Left>0cm</Left>
            <Height>8cm</Height>
            <Width>17cm</Width>
            <Style>
              <FontFamily>Arial</FontFamily>
            </Style>
          </Chart>
          <Tablix Name="Table1">
            <TablixBody>
              <TablixColumns>
                <TablixColumn>
                  <Width>5cm</Width>
                </TablixColumn>
                <TablixColumn>
                  <Width>4cm</Width>
                </TablixColumn>
              </TablixColumns>
              <TablixRows>
                <TablixRow>
                  <Height>0.635cm</Height>
                  <TablixCells>
                    ${cell(HEADER, 'Header', 'Month')}
                    ${cell(HEADER, 'Header1', 'Amount', 'Right')}
                  </TablixCells>
                </TablixRow>
                <TablixRow>
                  <Height>0.635cm</Height>
                  <TablixCells>
                    ${cell(DETAIL, 'Cell', '=Fields!Month.Value')}
                    ${cell(DETAIL, 'Cell1', '=Fields!Amount.Value', 'Right')}
                  </TablixCells>
                </TablixRow>
                <TablixRow>
                  <Height>0.635cm</Height>
                  <TablixCells>
                    ${cell(TOTAL, 'Total', 'Total')}
                    ${cell(TOTAL, 'Total1', '=Sum(Fields!Amount.Value)', 'Right')}
                  </TablixCells>
                </TablixRow>
              </TablixRows>
            </TablixBody>
            <TablixColumnHierarchy>
              <TablixMembers>
                <TablixMember/>
                <TablixMember/>
              </TablixMembers>
            </TablixColumnHierarchy>
            <TablixRowHierarchy>
              <TablixMembers>
                <TablixMember>
                  <KeepWithGroup>After</KeepWithGroup>
                  <RepeatOnNewPage>true</RepeatOnNewPage>
                </TablixMember>
                <TablixMember>
                  <Group Name="Table1_Details"/>
                </TablixMember>
                <TablixMember>
                  <KeepWithGroup>Before</KeepWithGroup>
                </TablixMember>
              </TablixMembers>
            </TablixRowHierarchy>
            <DataSetName>Example</DataSetName>
            <Top>10.2cm</Top>
            <Left>0cm</Left>
            <Height>1.905cm</Height>
            <Width>9cm</Width>
            <Style/>
          </Tablix>
        </ReportItems>
        <Height>18cm</Height>
        <Style />
      </Body>
      <Width>17cm</Width>
      <Page>
        <PageFooter>
          <Height>1cm</Height>
          <PrintOnFirstPage>true</PrintOnFirstPage>
          <PrintOnLastPage>true</PrintOnLastPage>
          <ReportItems>
            <Textbox Name="Textbox2">
              <CanGrow>true</CanGrow>
              <KeepTogether>true</KeepTogether>
              <Paragraphs>
                <Paragraph>
                  <TextRuns>
                    <TextRun>
                      <Value>=&quot;Page &quot; &amp; Globals!PageNumber &amp; &quot; of &quot; &amp; Globals!TotalPages</Value>
                      <Style>
                        <FontSize>8pt</FontSize>
                        <Color>#6b7280</Color>
                      </Style>
                    </TextRun>
                  </TextRuns>
                  <Style>
                    <TextAlign>Right</TextAlign>
                  </Style>
                </Paragraph>
              </Paragraphs>
              <Top>0.2cm</Top>
              <Left>0cm</Left>
              <Height>0.6cm</Height>
              <Width>17cm</Width>
              <Style>
                <PaddingLeft>2pt</PaddingLeft>
                <PaddingRight>2pt</PaddingRight>
                <PaddingTop>2pt</PaddingTop>
                <PaddingBottom>2pt</PaddingBottom>
              </Style>
            </Textbox>
          </ReportItems>
        </PageFooter>
        ${END}
`;
