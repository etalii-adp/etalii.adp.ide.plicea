/* The text of a new JasperReports report, in the form versions up to 6 and Jaspersoft Studio read: one with nothing on a
   page of A4, and one with a title, a chart and a table of a few example rows and a footer with the number of the page,
   so that a person sees at once how the parts belong together. */
import { newUuid } from './values';

const escaped = (words: string): string =>
  words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (words: string): string => `<![CDATA[${words.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`;
const start = (name: string): string => `<?xml version="1.0" encoding="UTF-8"?>
<jasperReport xmlns="http://jasperreports.sourceforge.net/jasperreports" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://jasperreports.sourceforge.net/jasperreports http://jasperreports.sourceforge.net/xsd/jasperreport.xsd" name="${escaped(name)}" pageWidth="595" pageHeight="842" whenNoDataType="AllSectionsNoDetail" columnWidth="495" leftMargin="50" rightMargin="50" topMargin="50" bottomMargin="50" uuid="${newUuid()}">`;
const item = (x: number, y: number, width: number, height: number, more = ''): string =>
  `<reportElement x="${x}" y="${y}" width="${width}" height="${height}" uuid="${newUuid()}"${more}/>`;

/** A report with nothing on it, which the agent starts with and fills itself. */
export const newEmptyFile = (): string => `${start('Report')}
  <title>
    <band height="500" splitType="Stretch"/>
  </title>
  <pageFooter>
    <band height="30" splitType="Stretch"/>
  </pageFooter>
</jasperReport>
`;

const ROWS: ReadonlyArray<readonly [month: string, planned: number, actual: number]> = [
  ['January', 120, 112],
  ['February', 130, 134],
  ['March', 145, 151],
  ['April', 150, 143],
  ['May', 160, 168],
  ['June', 170, 181],
];
const FLOATS = ' positionType="Float"';
const cell = (part: string, words: string, field: boolean, at: number, width: number): string => {
  const right = at ? ' textAlignment="Right"' : '';
  const bold = part === 'detailCell' ? '' : '\n              <font isBold="true"/>\n            ';
  const [open, close] = field
    ? [`textField textAdjust="StretchHeight"${at ? ' pattern="#,##0.###"' : ''} isBlankWhenNull="true"`, 'textField']
    : ['staticText', 'staticText'];
  const said = field ? `<textFieldExpression>${cdata(words)}</textFieldExpression>` : `<text>${cdata(words)}</text>`;
  const pen = part === 'columnFooter' ? 'topPen' : 'bottomPen';
  return `          <jr:${part} height="20" rowSpan="1">
            <box>
              <${pen} lineWidth="0.5" lineColor="#D5DAE1"/>
            </box>
            <${open}>
              ${item(4, 0, width - 8, 20)}
              <textElement${right} verticalAlignment="Middle">${bold ? bold.replace(/ {14}/g, '                ').replace(/ {12}$/, '              ') : ''}</textElement>
              ${said}
            </${close}>
          </jr:${part}>`;
};
const column = (name: string, at: number): string => {
  const width = at ? 160 : 175;
  return `        <jr:column width="${width}" uuid="${newUuid()}">
${cell('columnHeader', name, false, at, width)}
${cell('columnFooter', at ? `$V{${name}_Sum}` : 'Total', at > 0, at, width)}
${cell('detailCell', `$F{${name}}`, true, at, width)}
        </jr:column>`;
};
const series = (name: string): string => `          <categorySeries>
            <seriesExpression><![CDATA["${name}"]]></seriesExpression>
            <categoryExpression><![CDATA[$F{Month}]]></categoryExpression>
            <valueExpression><![CDATA[$F{${name}}]]></valueExpression>
          </categorySeries>`;
const total = (name: string): string => `    <variable name="${name}_Sum" class="java.lang.Double" calculation="Sum">
      <variableExpression><![CDATA[$F{${name}}]]></variableExpression>
    </variable>`;
/** A report with an example of each part under a title, which a person starts with. */
export const newExampleFile = (name: string): string => `${start(name)}
  <subDataset name="Example" uuid="${newUuid()}">
    <property name="net.sf.jasperreports.csv.locale.code" value="en"/>
    <parameter name="CSV_READER" class="java.io.Reader" isForPrompting="false">
      <defaultValueExpression><![CDATA[new java.io.StringReader(
  "Month,Planned,Actual\\n" +
${ROWS.map(row => `  "${row.join(',')}\\n"`).join(' +\n')}
)]]></defaultValueExpression>
    </parameter>
    <parameter name="CSV_USE_FIRST_ROW_AS_HEADER" class="java.lang.Boolean" isForPrompting="false">
      <defaultValueExpression><![CDATA[true]]></defaultValueExpression>
    </parameter>
    <queryString language="csv">
      <![CDATA[]]>
    </queryString>
    <field name="Month" class="java.lang.String"/>
    <field name="Planned" class="java.lang.Double"/>
    <field name="Actual" class="java.lang.Double"/>
${total('Planned')}
${total('Actual')}
  </subDataset>
  <title>
    <band height="480" splitType="Stretch">
      <staticText>
        ${item(0, 0, 495, 30)}
        <textElement verticalAlignment="Middle">
          <font size="20" isBold="true"/>
        </textElement>
        <text>${cdata(name)}</text>
      </staticText>
      <staticText>
        ${item(0, 32, 495, 18, ' forecolor="#5B6472"')}
        <textElement verticalAlignment="Middle"/>
        <text><![CDATA[Example figures: put your own rows in the view Table.]]></text>
      </staticText>
      <barChart>
        <chart isShowLegend="true">
          ${item(0, 60, 495, 240, FLOATS)}
          <chartTitle>
            <titleExpression><![CDATA["Planned and actual by month"]]></titleExpression>
          </chartTitle>
          <chartSubtitle/>
          <chartLegend position="Bottom"/>
        </chart>
        <categoryDataset>
          <dataset>
            <datasetRun subDataset="Example" uuid="${newUuid()}"/>
          </dataset>
${series('Planned')}
${series('Actual')}
        </categoryDataset>
        <barPlot>
          <plot orientation="Vertical">
            <seriesColor seriesOrder="0" color="#257DE0"/>
            <seriesColor seriesOrder="1" color="#F47230"/>
          </plot>
        </barPlot>
      </barChart>
      <componentElement>
        ${item(0, 316, 495, 60, FLOATS)}
        <jr:table xmlns:jr="http://jasperreports.sourceforge.net/jasperreports/components" whenNoDataType="AllSectionsNoDetail">
          <datasetRun subDataset="Example" uuid="${newUuid()}"/>
${['Month', 'Planned', 'Actual'].map((one, at) => column(one, at)).join('\n')}
        </jr:table>
      </componentElement>
    </band>
  </title>
  <pageFooter>
    <band height="30" splitType="Stretch">
      <textField>
        ${item(0, 10, 495, 18, ' forecolor="#5B6472"')}
        <textElement textAlignment="Right" verticalAlignment="Middle"/>
        <textFieldExpression><![CDATA["Page " + $V{PAGE_NUMBER}]]></textFieldExpression>
      </textField>
    </band>
  </pageFooter>
</jasperReport>
`;
