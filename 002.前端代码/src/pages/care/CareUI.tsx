import type { ReactNode } from 'react';
import { ConfigProvider } from 'antd';
import type { ThemeConfig } from 'antd';
import zhCN from 'antd/locale/zh_CN';

// Keep Ant Design controls, popup menus and dialogs on the same palette as
// the medical insurance analytics work area. Scope the theme to care routes.
const careTheme: ThemeConfig = {
 token: {
  colorPrimary:'#0156ff',
  colorPrimaryHover:'#246eff',
  colorPrimaryActive:'#0046d6',
  colorLink:'#0156ff',
  colorLinkHover:'#246eff',
  colorText:'#1d2b46',
  colorTextSecondary:'#62738e',
  colorTextTertiary:'#8192ab',
  colorTextPlaceholder:'#a1aec2',
  colorTextDisabled:'#a5b2c5',
  colorBgContainerDisabled:'#f2f5fa',
  colorBorder:'#e5ebf6',
  colorBorderSecondary:'#e7edf6',
  borderRadius:7,
  fontSize:13,
  controlHeight:36,
  colorFillAlter:'#f8faff',
 },
 components:{
  Button:{primaryShadow:'none',defaultShadow:'none',defaultBorderColor:'#e5ebf6',defaultColor:'#52647e',borderColorDisabled:'#e5ebf6',fontWeight:500},
  Table:{headerBg:'#f8faff',headerColor:'#8192ab',headerSplitColor:'transparent',borderColor:'#eef2f8',rowHoverBg:'#f8faff',rowSelectedBg:'#edf4ff',rowSelectedHoverBg:'#e7efff',cellPaddingBlock:12,cellPaddingInline:16,cellPaddingBlockSM:9,cellPaddingInlineSM:12},
  Tabs:{itemColor:'#62738e',itemSelectedColor:'#0156ff',itemActiveColor:'#0156ff',itemHoverColor:'#246eff',inkBarColor:'#0156ff',titleFontSize:14,horizontalItemGutter:28},
  Select:{optionSelectedBg:'#edf3ff',optionSelectedColor:'#0156ff',optionSelectedFontWeight:500,optionActiveBg:'#f5f8fd',multipleItemBg:'#eaf0fc'},
  Modal:{titleColor:'#1d2b46',titleFontSize:17,contentBg:'#fff',headerBg:'#fff',footerBg:'#fff'},
  Tag:{defaultColor:'#71849f',defaultBg:'#f2f5fa'},
  Descriptions:{labelColor:'#8192ab',contentColor:'#334155'},
  Pagination:{itemActiveBg:'#edf3ff'},
 },
};

export function CareTheme({children}:{children:ReactNode}) {
 return <ConfigProvider theme={careTheme} locale={zhCN}>{children}</ConfigProvider>;
}

type MetricProps={
 label:ReactNode;
 value:ReactNode;
 unit?:string;
 tone?:'blue'|'green'|'amber'|'red'|'muted';
 onClick?:()=>void;
 selected?:boolean;
};
export function CareMetric({label,value,unit,tone,onClick,selected}:MetricProps){
 const className='care-stat'+(tone?' care-stat-'+tone:'')+(selected?' is-selected':'')+(value===0||value==='0'?' is-zero':'');
 const content=<><span className="care-stat-label">{tone&&tone!=='muted'&&<i aria-hidden="true"/>}{label}</span><strong className="care-stat-value">{value}{unit&&<small>{unit}</small>}</strong></>;
 return onClick?<button type="button" className={className+' care-stat-action'} onClick={onClick} aria-pressed={!!selected}>{content}</button>:<article className={className}>{content}</article>;
}
